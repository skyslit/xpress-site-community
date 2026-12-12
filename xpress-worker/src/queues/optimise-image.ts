import { xpressQueue } from "@skyslit/xpress-defense";
import path from 'path';
import { minifyToMultipleSizes } from "../lib/tinypng";
import { getDb } from "../core/db";
import { ObjectId } from "mongodb";
import axios from 'axios';
import Cloudflare from 'cloudflare';
import { adjustSiteMediaUsage } from "../lib/site-media-usage";
import { getMediaStorage, isLocalStorage, isStorageNotFoundError } from "../lib/storage";

// Media storage is S3 (BUCKET_*) or the local store; misconfiguration fails here at startup.
getMediaStorage();

// CDN purge only applies to the S3 + Cloudflare setup.
const cfClient = !isLocalStorage('media') && process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ZONE_ID
    ? new Cloudflare({ apiToken: process.env.CLOUDFLARE_API_TOKEN })
    : null;

if (!isLocalStorage('media') && !cfClient) {
    throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID must be set');
}

const TestQueue = new xpressQueue.Queue('optimise-image');

export async function getFile(_siteId: string, fileId: string) {
    const fileKey = path.posix.join(_siteId, fileId);

    return getMediaStorage().getStream(fileKey);
}

export async function processBinary(fileKey: string, fileBuffer: Buffer): Promise<{ totalBytes: number, sizeInfo: { size: string, bytes: number }[] }> {
    const tinyBuffer = await minifyToMultipleSizes(fileBuffer);

    await Promise.all(Object.keys(tinyBuffer).map(async (size) => {
        let __fileKey = fileKey;

        if (size !== 'x1400') {
            __fileKey = `${fileKey}_${size}`;
        }

        await getMediaStorage().put(__fileKey, tinyBuffer[size as keyof typeof tinyBuffer], {
            contentType: 'image/webp',
            publicRead: true,
        });
    }));

    const totalBytes = Object.values(tinyBuffer).reduce((acc, curr) => acc + curr.length, 0);
    const sizeInfo = Object.keys(tinyBuffer).map((size) => {
        return {
            size,
            bytes: tinyBuffer[size as keyof typeof tinyBuffer].length
        }
    });

    return {
        totalBytes,
        sizeInfo
    }
}

async function purgeCache(fileKey: string) {
    if (!cfClient) return;
    const CDN_HOST_NAME = `https://cdn.${process.env.BASE_DOMAIN}`;
    const url = new URL(CDN_HOST_NAME);
    url.pathname = fileKey;

    const files = [
        url.toString(),
        `${url.toString()}_x700`,
        `${url.toString()}_x450`,
        `${url.toString()}_x450_gs`
    ];

    try {
        const op = await cfClient.cache.purge({
            zone_id: process.env.CLOUDFLARE_ZONE_ID,
            files
        });

        console.log('Purged cache for', files, op);
    } catch (e: any) {
        console.error('Error purging cache for', fileKey, e);
    }
}

async function processFile(siteId: string, fileId: string) {
    const storageCollection = getDb().collection('storage');
    const fileObjectId = ObjectId.createFromHexString(fileId);

    try {
        const existing = await storageCollection.findOne(
            { _id: fileObjectId },
            { projection: { bytes: 1 } },
        );
        const previousBytes =
            typeof existing?.bytes === 'number' && Number.isFinite(existing.bytes)
                ? existing.bytes
                : 0;

        const reader = await getFile(siteId, fileId)

        const fileKey = path.join(siteId, fileId);

        const chunks: Buffer[] = [];
        for await (const chunk of reader) {
            chunks.push(chunk);
        }
        const buffer = Buffer.concat(chunks);

        const { totalBytes, sizeInfo } = await processBinary(fileKey, buffer);
        const delta = totalBytes - previousBytes

        // Optimistic match on previous bytes — skip $inc if deleted or already settled.
        const updated = await storageCollection.updateOne(
            { _id: fileObjectId, bytes: previousBytes },
            {
                $set: {
                    fileKey,
                    partial: false,
                    bytes: totalBytes,
                    sizeInfo
                },
                $addToSet: {
                    tags: 'multiple_sizes'
                } as any
            }
        );

        if (updated.matchedCount === 0) return;

        try {
            await adjustSiteMediaUsage(siteId, 'images', { bytes: delta });
        } catch (adjustError) {
            // Revert bytes so a retry can settle again.
            await storageCollection.updateOne(
                { _id: fileObjectId, bytes: totalBytes },
                { $set: { bytes: previousBytes } },
            );
            throw adjustError;
        }

        await purgeCache(fileKey);

        console.log('Optimised image', siteId, fileId);
    } catch (e: any) {
        const isNoSuchKeyError = isStorageNotFoundError(e);
        if (isNoSuchKeyError) {
            const removed = await storageCollection.findOneAndDelete(
                { _id: fileObjectId },
                { projection: { bytes: 1 } },
            );
            if (removed) {
                const removedBytes =
                    typeof removed.bytes === 'number' && Number.isFinite(removed.bytes)
                        ? removed.bytes
                        : 0;
                await adjustSiteMediaUsage(siteId, 'images', {
                    bytes: -removedBytes,
                    count: -1,
                });
            }
            console.log('Deleted file', siteId, fileId);
        }
        throw e;
    }
}

TestQueue.onItem = async (item) => {
    const payload = JSON.parse(item.content.payload);
    const { items } = payload;

    await Promise.allSettled(items.map(async (item: any) => {
        const { siteId, fileId } = item;
        await processFile(siteId, fileId);
    }));
}

export default TestQueue;
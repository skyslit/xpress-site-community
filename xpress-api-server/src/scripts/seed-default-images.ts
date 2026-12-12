/**
 * Seeds the shared template images (siteId `default-images`) that new stores
 * start with. This replaces xpress-site-app's
 * database-setup/migration-scripts/default-images/sync.js, which pushed the same
 * folder through the web app's /api/file/upload. This script writes straight to
 * Mongo and the media storage driver (local disk or S3, whichever is set up).
 *
 * Each image becomes a `storage` document, looked up by fileName (store
 * creation resolves images by name, see services/site-creation/get-default-image.ts),
 * plus a webp object at `default-images/<_id>`. Pages refer to it as `defl-<_id>`.
 * An optimise-image job then builds the size variants.
 *
 * Idempotent: an image is skipped when its document is complete and its object
 * exists, so this is safe to run on every boot.
 *
 *   node dist/scripts/seed-default-images.js [--dir <folder>] [--force]
 */
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { MongoClient, ObjectId } from 'mongodb';
import moment from 'moment';
import sharp from 'sharp';
import { xpressQueue } from '@skyslit/xpress-defense';
import { setDb } from '../db';
import { getMediaBucketLabel, getMediaStorage } from '../lib/storage';

const SITE_ID = 'default-images';
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const CONCURRENCY = 4;
const JOB_BATCH_SIZE = 20;

function parseArgs(argv: string[]) {
    let dir = process.env.DEFAULT_IMAGES_DIR || path.resolve(__dirname, '../../seed/default-images');
    let force = false;
    for (let i = 2; i < argv.length; i += 1) {
        if (argv[i] === '--dir' && argv[i + 1]) dir = path.resolve(argv[++i]);
        else if (argv[i] === '--force') force = true;
        else throw new Error(`Unknown argument: ${argv[i]}. Usage: seed-default-images [--dir <folder>] [--force]`);
    }
    return { dir, force };
}

async function main() {
    const { dir, force } = parseArgs(process.argv);
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required');

    const fileNames = (await readdir(dir, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
        .map((entry) => entry.name)
        .sort();

    const client = new MongoClient(process.env.MONGO_URI);
    await client.connect();
    const db = client.db();
    setDb(db);

    const collection = db.collection('storage');
    const storage = getMediaStorage();
    const bucketName = getMediaBucketLabel();

    const existing = new Map(
        (await collection.find({ siteId: SITE_ID }, { projection: { fileName: 1, fileKey: 1, partial: 1 } }).toArray())
            .map((doc) => [String(doc.fileName), doc]),
    );

    let skipped = 0;
    let failed = 0;
    const written: string[] = [];

    async function seedOne(fileName: string) {
        const doc = existing.get(fileName);
        if (!force && doc && doc.partial === false && doc.fileKey) {
            if (await storage.head(String(doc.fileKey))) {
                skipped += 1;
                return;
            }
        }

        // Same pipeline as an upload (services/site-files): rotate, re-encode as webp.
        const processed = await sharp(await readFile(path.join(dir, fileName))).rotate().webp({ quality: 85 }).toBuffer();

        const _id: ObjectId = doc?._id ?? new ObjectId();
        const fileKey = `${SITE_ID}/${String(_id)}`;
        if (!doc) {
            await collection.insertOne({
                _id,
                siteId: SITE_ID,
                generatedBy: 'human',
                bytes: processed.length,
                fileKey: null,
                fileName,
                imageInfo: { width: 0, height: 0, type: path.extname(fileName) },
                internalBucketName: bucketName,
                partial: true,
                partialImageIndex: 0,
                uploadedAt: moment().utc().toDate(),
                contentType: 'image/webp',
                ghostImage: false,
                originalImageId: null,
                compressed: true,
                compressedAt: moment().utc().toDate(),
                tags: ['minified'],
            });
        }

        await storage.put(fileKey, processed, { contentType: 'image/webp', publicRead: true });
        await collection.updateOne(
            { _id },
            { $set: { fileKey, partial: false, bytes: processed.length, sizeInfo: [{ size: 'x1400', bytes: processed.length }] } },
        );
        written.push(String(_id));
    }

    const queue = [...fileNames];
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
        for (let fileName = queue.shift(); fileName; fileName = queue.shift()) {
            try {
                await seedOne(fileName);
            } catch (error) {
                failed += 1;
                console.error(`FAIL ${fileName}:`, error instanceof Error ? error.message : error);
            }
        }
    }));

    // Size variants are built by the worker, as for any upload. The renderer
    // serves the main image until they exist, so a queue failure is not fatal.
    let queued = 0;
    for (let i = 0; i < written.length; i += JOB_BATCH_SIZE) {
        const items = written.slice(i, i + JOB_BATCH_SIZE).map((fileId) => ({ siteId: SITE_ID, fileId }));
        try {
            const job = await xpressQueue.createJob(SITE_ID, 'optimise-image', JSON.stringify({ items }), 3);
            await xpressQueue.pushToQueue('optimise-image', job);
            queued += items.length;
        } catch (error) {
            console.warn('optimise-image enqueue failed (variants will be missing):', error instanceof Error ? error.message : error);
        }
    }

    console.log(`default-images: ${fileNames.length} found, ${written.length} written, ${skipped} already present, ${failed} failed, ${queued} queued for variants`);

    await xpressQueue.closeRabbitMQConnection().catch(() => undefined);
    await client.close();
    return failed === 0;
}

main()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((error) => {
        console.error('seed-default-images failed:', error);
        process.exit(1);
    });

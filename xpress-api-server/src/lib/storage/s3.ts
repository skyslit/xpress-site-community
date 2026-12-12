/**
 * S3 object store on AWS SDK v3 (@aws-sdk/client-s3).
 *
 * NOTE: copied verbatim into the services that use SDK v3 (api-server, renderer).
 */
import {
    DeleteObjectCommand,
    DeleteObjectsCommand,
    GetObjectCommand,
    HeadObjectCommand,
    ListObjectsV2Command,
    PutObjectCommand,
    S3Client,
} from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import type { ObjectInfo, ObjectStore, PutBody, PutOptions } from './types';
import { isStorageNotFoundError, StorageNotFoundError } from './types';

export function createS3Client(endpoint: string, accessKeyId: string, secretAccessKey: string): S3Client {
    return new S3Client({
        region: 'auto',
        endpoint,
        credentials: { accessKeyId, secretAccessKey },
        // R2/Spaces compatibility; also required for presigned PUTs from the browser.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
    });
}

async function streamToBuffer(stream: Readable): Promise<Buffer> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}

export class S3ObjectStore implements ObjectStore {
    readonly kind = 's3' as const;

    constructor(readonly client: S3Client, readonly bucket: string) {}

    async put(key: string, body: PutBody, options: PutOptions = {}): Promise<void> {
        // PutObject needs a known length for streams; buffer streams of unknown size.
        const payload = body instanceof Readable && options.contentLength === undefined
            ? await streamToBuffer(body)
            : body;
        await this.client.send(new PutObjectCommand({
            Bucket: this.bucket,
            Key: key,
            Body: payload,
            ContentType: options.contentType,
            ContentLength: options.contentLength,
            ...(options.publicRead ? { ACL: 'public-read' as const } : {}),
        }));
    }

    async head(key: string): Promise<ObjectInfo | null> {
        try {
            const result = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
            return {
                size: result.ContentLength ?? 0,
                contentType: result.ContentType ?? null,
                lastModified: result.LastModified ?? null,
            };
        } catch (error) {
            if (isStorageNotFoundError(error)) return null;
            throw error;
        }
    }

    private async getBody(key: string) {
        try {
            const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
            if (!result.Body) throw new StorageNotFoundError(key);
            return result.Body;
        } catch (error) {
            if (isStorageNotFoundError(error)) throw new StorageNotFoundError(key);
            throw error;
        }
    }

    async getStream(key: string): Promise<Readable> {
        return (await this.getBody(key)) as Readable;
    }

    async getBuffer(key: string): Promise<Buffer> {
        return Buffer.from(await (await this.getBody(key)).transformToByteArray());
    }

    async getText(key: string): Promise<string> {
        return (await this.getBody(key)).transformToString();
    }

    async delete(key: string): Promise<void> {
        await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    }

    async deleteMany(keys: string[]): Promise<void> {
        for (let i = 0; i < keys.length; i += 1000) {
            const batch = keys.slice(i, i + 1000);
            if (batch.length === 0) continue;
            await this.client.send(new DeleteObjectsCommand({
                Bucket: this.bucket,
                Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
            }));
        }
    }

    async listKeys(prefix: string): Promise<string[]> {
        const keys: string[] = [];
        let continuationToken: string | undefined;
        do {
            const listed = await this.client.send(new ListObjectsV2Command({
                Bucket: this.bucket,
                Prefix: prefix,
                ContinuationToken: continuationToken,
            }));
            for (const object of listed.Contents || []) {
                if (object.Key) keys.push(object.Key);
            }
            continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
        } while (continuationToken);
        return keys;
    }

    async deletePrefix(prefix: string): Promise<void> {
        await this.deleteMany(await this.listKeys(prefix));
    }
}

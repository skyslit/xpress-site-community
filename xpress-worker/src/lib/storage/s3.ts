/**
 * S3 object store on AWS SDK v2 (aws-sdk).
 *
 * NOTE: copied verbatim into the services that use SDK v2 (worker, ai).
 */
import { S3 } from 'aws-sdk';
import type { Readable } from 'node:stream';
import type { ObjectInfo, ObjectStore, PutBody, PutOptions } from './types';
import { isStorageNotFoundError, StorageNotFoundError } from './types';

export function createS3Client(endpoint: string, accessKeyId: string, secretAccessKey: string): S3 {
    return new S3({
        region: 'auto',
        endpoint,
        credentials: { accessKeyId, secretAccessKey },
        signatureVersion: 'v4',
    });
}

export class S3ObjectStore implements ObjectStore {
    readonly kind = 's3' as const;

    constructor(readonly client: S3, readonly bucket: string) {}

    async put(key: string, body: PutBody, options: PutOptions = {}): Promise<void> {
        await this.client.upload({
            Bucket: this.bucket,
            Key: key,
            Body: body,
            ContentType: options.contentType,
            ...(options.contentLength !== undefined ? { ContentLength: options.contentLength } : {}),
            ...(options.publicRead ? { ACL: 'public-read' } : {}),
        }).promise();
    }

    async head(key: string): Promise<ObjectInfo | null> {
        try {
            const result = await this.client.headObject({ Bucket: this.bucket, Key: key }).promise();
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

    async getStream(key: string): Promise<Readable> {
        // HEAD first so a missing object rejects here instead of erroring later on the stream.
        if (!(await this.head(key))) throw new StorageNotFoundError(key);
        return this.client.getObject({ Bucket: this.bucket, Key: key }).createReadStream();
    }

    async getBuffer(key: string): Promise<Buffer> {
        try {
            const result = await this.client.getObject({ Bucket: this.bucket, Key: key }).promise();
            return Buffer.from(result.Body as Uint8Array);
        } catch (error) {
            if (isStorageNotFoundError(error)) throw new StorageNotFoundError(key);
            throw error;
        }
    }

    async getText(key: string): Promise<string> {
        return (await this.getBuffer(key)).toString('utf8');
    }

    async delete(key: string): Promise<void> {
        await this.client.deleteObject({ Bucket: this.bucket, Key: key }).promise();
    }

    async deleteMany(keys: string[]): Promise<void> {
        for (let i = 0; i < keys.length; i += 1000) {
            const batch = keys.slice(i, i + 1000);
            if (batch.length === 0) continue;
            await this.client.deleteObjects({
                Bucket: this.bucket,
                Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
            }).promise();
        }
    }

    async listKeys(prefix: string): Promise<string[]> {
        const keys: string[] = [];
        let continuationToken: string | undefined;
        do {
            const listed = await this.client.listObjectsV2({
                Bucket: this.bucket,
                Prefix: prefix,
                ContinuationToken: continuationToken,
            }).promise();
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

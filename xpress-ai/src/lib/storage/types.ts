/**
 * Object storage interface shared by the S3 and local filesystem drivers.
 *
 * NOTE: copied verbatim into each service's src/lib/storage/. Keep the copies
 * identical; it will move into @skyslit/xpress-defense later.
 */
import type { Readable } from 'node:stream';

export type PutBody = Buffer | string | Readable;

export type PutOptions = {
    contentType?: string;
    /** S3 only: upload with ACL public-read (the local store is always served publicly by the renderer). */
    publicRead?: boolean;
    /** When set, the write fails if the body's size differs. */
    contentLength?: number;
};

export type ObjectInfo = {
    size: number;
    contentType: string | null;
    lastModified: Date | null;
};

export interface ObjectStore {
    readonly kind: 'local' | 's3';
    put(key: string, body: PutBody, options?: PutOptions): Promise<void>;
    /** Resolves null when the object does not exist. */
    head(key: string): Promise<ObjectInfo | null>;
    /** Rejects with StorageNotFoundError when the object does not exist. */
    getStream(key: string): Promise<Readable>;
    getBuffer(key: string): Promise<Buffer>;
    getText(key: string): Promise<string>;
    /** Deleting a missing object is not an error. */
    delete(key: string): Promise<void>;
    deleteMany(keys: string[]): Promise<void>;
    listKeys(prefix: string): Promise<string[]>;
    deletePrefix(prefix: string): Promise<void>;
}

/** Named `NotFound` so existing checks such as `error.name === 'NotFound'` keep working. */
export class StorageNotFoundError extends Error {
    readonly key: string;

    constructor(key: string) {
        super(`Object not found: ${key}`);
        this.name = 'NotFound';
        this.key = key;
    }
}

export function isStorageNotFoundError(error: unknown): boolean {
    const name = (error as { name?: string })?.name;
    const code = (error as { code?: string })?.code;
    const httpStatus =
        (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode ??
        (error as { statusCode?: number })?.statusCode;
    return name === 'NoSuchKey' || name === 'NotFound' || code === 'NoSuchKey' || code === 'NotFound' || httpStatus === 404;
}

/**
 * Object storage entry point for this service.
 *
 *   getMediaStorage()     site media, reviews, videos, PDFs (BUCKET_* or local)
 *   getTemplateStorage()  theme templates (DO_BUCKET_* + TEMPLATE_BUCKET_NAME, or local)
 *
 * With no bucket endpoint configured, objects are stored on the local
 * filesystem under XPRESS_DATA_DIR (see ./config.ts) and served publicly by
 * xpress-renderer under /cdn.
 */
import { getLocalStorageRoot, isLocalStorage } from './config';
import { LocalObjectStore } from './local';
import { createS3Client, S3ObjectStore } from './s3';
import type { ObjectStore } from './types';

export * from './config';
export * from './types';
export { LocalObjectStore } from './local';
export { S3ObjectStore } from './s3';

function requireEnv(name: string, purpose: string): string {
    const value = (process.env[name] || '').trim();
    if (!value) {
        throw new Error(`${name} must be set for ${purpose} (or unset the bucket endpoint to use local storage)`);
    }
    return value;
}

let mediaStorage: ObjectStore | null = null;
let templateStorage: ObjectStore | null = null;

export function getMediaStorage(): ObjectStore {
    if (!mediaStorage) {
        mediaStorage = isLocalStorage('media')
            ? new LocalObjectStore(getLocalStorageRoot('media'))
            : new S3ObjectStore(
                createS3Client(
                    requireEnv('BUCKET_S3_ENDPOINT', 'media storage'),
                    requireEnv('BUCKET_ACCESS_KEY_ID', 'media storage'),
                    requireEnv('BUCKET_SECRET_ACCESS_KEY', 'media storage'),
                ),
                requireEnv('BUCKET_NAME', 'media storage'),
            );
    }
    return mediaStorage;
}

export function getTemplateStorage(): ObjectStore {
    if (!templateStorage) {
        templateStorage = isLocalStorage('templates')
            ? new LocalObjectStore(getLocalStorageRoot('templates'))
            : new S3ObjectStore(
                createS3Client(
                    requireEnv('DO_BUCKET_S3_ENDPOINT', 'template storage'),
                    requireEnv('DO_BUCKET_ACCESS_KEY_ID', 'template storage'),
                    requireEnv('DO_BUCKET_SECRET_ACCESS_KEY', 'template storage'),
                ),
                requireEnv('TEMPLATE_BUCKET_NAME', 'template storage'),
            );
    }
    return templateStorage;
}

/** Label recorded on stored documents (e.g. storage.internalBucketName). */
export function getMediaBucketLabel(): string {
    return isLocalStorage('media') ? 'local' : (process.env.BUCKET_NAME || '');
}

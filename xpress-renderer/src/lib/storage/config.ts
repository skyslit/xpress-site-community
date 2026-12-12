/**
 * Storage configuration from the environment.
 *
 * NOTE: copied verbatim into each service's src/lib/storage/. Keep the copies
 * identical; it will move into @skyslit/xpress-defense later.
 *
 * - Media objects use S3 when BUCKET_S3_ENDPOINT is set, otherwise the local store.
 * - Template objects use S3 when DO_BUCKET_S3_ENDPOINT is set, otherwise the local store.
 * - All local state lives under XPRESS_DATA_DIR (default /data), the one volume
 *   a self-hosted deployment mounts:
 *     <XPRESS_DATA_DIR>/storage/media
 *     <XPRESS_DATA_DIR>/storage/templates
 *   STORAGE_LOCAL_DIR overrides <XPRESS_DATA_DIR>/storage.
 */
import { join, resolve } from 'node:path';

export type BucketId = 'media' | 'templates';

/** Default public URL prefix for locally stored media, served by xpress-renderer under /cdn. */
export const DEFAULT_LOCAL_PUBLIC_ASSET_BASE_URL = 'http://localhost:3000/cdn';

function env(name: string): string {
    return (process.env[name] || '').trim();
}

export function getDataDir(): string {
    return resolve(env('XPRESS_DATA_DIR') || '/data');
}

export function getLocalStorageRoot(bucket: BucketId): string {
    return join(env('STORAGE_LOCAL_DIR') ? resolve(env('STORAGE_LOCAL_DIR')) : join(getDataDir(), 'storage'), bucket);
}

export function isLocalStorage(bucket: BucketId): boolean {
    return bucket === 'media' ? !env('BUCKET_S3_ENDPOINT') : !env('DO_BUCKET_S3_ENDPOINT');
}

/**
 * Base URL browsers and third parties use to fetch public media objects.
 * PUBLIC_ASSET_BASE_URL wins; otherwise the renderer's /cdn in local mode,
 * or https://cdn.<BASE_DOMAIN> with S3 (the existing behaviour).
 */
export function getPublicAssetBaseUrl(localDefault: string = DEFAULT_LOCAL_PUBLIC_ASSET_BASE_URL): string {
    const explicit = env('PUBLIC_ASSET_BASE_URL');
    if (explicit) return explicit.replace(/\/+$/, '');
    if (isLocalStorage('media')) return localDefault.replace(/\/+$/, '');
    return `https://cdn.${process.env.BASE_DOMAIN}`;
}

export function publicAssetUrl(key: string, localDefault?: string): string {
    return `${getPublicAssetBaseUrl(localDefault)}/${key.replace(/^\/+/, '')}`;
}

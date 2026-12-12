import { posix } from 'path';
import { getMediaStorage, isStorageNotFoundError } from './lib/storage';
import { logCaught } from './lib/story-log';

/**
 * Reads a site file, preferring the requested quality variant (`<key>_<quality>`)
 * and falling back to the original when the variant is missing.
 * Resolves null when neither exists.
 */
export async function getFile(
    _siteId: string,
    fileId: string,
    quality?: string,
): Promise<{ bytes: Buffer; contentType: string | null } | null> {
    const storage = getMediaStorage();
    const fileKey = posix.join(_siteId, fileId);
    const keys = quality ? [`${fileKey}_${quality}`, fileKey] : [fileKey];

    for (const key of keys) {
        try {
            const info = await storage.head(key);
            if (!info) {
                if (key !== fileKey) {
                    logCaught('File variant missing', new Error(`Missing ${key}`), { fileId }, { level: 'warn', siteId: _siteId });
                }
                continue;
            }
            return { bytes: await storage.getBuffer(key), contentType: info.contentType };
        } catch (error) {
            if (isStorageNotFoundError(error)) continue;
            throw error;
        }
    }
    return null;
}

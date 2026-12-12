/**
 * Local filesystem object store, used when no S3 bucket is configured.
 *
 * NOTE: this file is copied verbatim into each service's src/lib/storage/
 * (api-server, renderer, worker, ai). Keep the copies identical; it will move
 * into @skyslit/xpress-defense later.
 *
 * Layout under the store root (e.g. /data/storage/media):
 *   objects/<key>        object bytes
 *   meta/<key>.json      { contentType }
 *   .tmp/                in-flight writes, renamed into objects/ when complete
 */
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ObjectInfo, ObjectStore, PutBody, PutOptions } from './types';
import { StorageNotFoundError } from './types';

const CONTENT_TYPES: Record<string, string> = {
    '.css': 'text/css',
    '.gif': 'image/gif',
    '.htm': 'text/html',
    '.html': 'text/html',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.map': 'application/json',
    '.mjs': 'text/javascript',
    '.mov': 'video/quicktime',
    '.mp4': 'video/mp4',
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.tgz': 'application/gzip',
    '.ttf': 'font/ttf',
    '.txt': 'text/plain',
    '.webm': 'video/webm',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.xml': 'application/xml',
};

export function contentTypeFromKey(key: string): string | null {
    return CONTENT_TYPES[extname(key).toLowerCase()] || null;
}

/**
 * Splits an object key into safe path segments. Rejects anything that could
 * escape the store root. A trailing slash is allowed only for prefixes.
 */
function keySegments(key: string, allowTrailingSlash = false): string[] {
    if (typeof key !== 'string' || key.length === 0 || key.length > 1024 || key.includes('\0') || key.includes('\\')) {
        throw new Error(`Invalid storage key: ${JSON.stringify(key)}`);
    }
    const trimmed = allowTrailingSlash ? key.replace(/\/+$/, '') : key;
    const segments = trimmed.split('/');
    for (const segment of segments) {
        if (segment === '' || segment === '.' || segment === '..') {
            throw new Error(`Invalid storage key: ${JSON.stringify(key)}`);
        }
    }
    return segments;
}

function isEnoent(error: unknown): boolean {
    return (error as NodeJS.ErrnoException)?.code === 'ENOENT';
}

export class LocalObjectStore implements ObjectStore {
    readonly kind = 'local' as const;
    readonly root: string;

    constructor(root: string) {
        this.root = resolve(root);
    }

    /** Absolute path of an object's bytes; throws on an unsafe key. */
    objectPath(key: string): string {
        return join(this.root, 'objects', ...keySegments(key));
    }

    private metaPath(key: string): string {
        return join(this.root, 'meta', ...keySegments(key)) + '.json';
    }

    async put(key: string, body: PutBody, options: PutOptions = {}): Promise<void> {
        const target = this.objectPath(key);
        const tmpDir = join(this.root, '.tmp');
        const tmp = join(tmpDir, randomUUID());
        await mkdir(tmpDir, { recursive: true });
        await mkdir(dirname(target), { recursive: true });

        try {
            if (Buffer.isBuffer(body) || typeof body === 'string') {
                await writeFile(tmp, body);
            } else {
                await pipeline(body, createWriteStream(tmp));
            }
            if (options.contentLength !== undefined) {
                const { size } = await stat(tmp);
                if (size !== options.contentLength) {
                    throw new Error(`Upload size mismatch for ${key}: expected ${options.contentLength}, got ${size}`);
                }
            }
            await rename(tmp, target);
        } catch (error) {
            await rm(tmp, { force: true });
            throw error;
        }

        const metaPath = this.metaPath(key);
        await mkdir(dirname(metaPath), { recursive: true });
        await writeFile(metaPath, JSON.stringify({
            contentType: options.contentType || contentTypeFromKey(key) || 'application/octet-stream',
        }));
    }

    async head(key: string): Promise<ObjectInfo | null> {
        let stats;
        try {
            stats = await stat(this.objectPath(key));
        } catch (error) {
            if (isEnoent(error)) return null;
            throw error;
        }
        if (!stats.isFile()) return null;
        return {
            size: stats.size,
            contentType: await this.readContentType(key),
            lastModified: stats.mtime,
        };
    }

    async getStream(key: string): Promise<Readable> {
        const info = await this.head(key);
        if (!info) throw new StorageNotFoundError(key);
        return createReadStream(this.objectPath(key));
    }

    async getBuffer(key: string): Promise<Buffer> {
        try {
            return await readFile(this.objectPath(key));
        } catch (error) {
            if (isEnoent(error)) throw new StorageNotFoundError(key);
            throw error;
        }
    }

    async getText(key: string): Promise<string> {
        return (await this.getBuffer(key)).toString('utf8');
    }

    async delete(key: string): Promise<void> {
        await unlink(this.objectPath(key)).catch((error) => {
            if (!isEnoent(error)) throw error;
        });
        await unlink(this.metaPath(key)).catch((error) => {
            if (!isEnoent(error)) throw error;
        });
    }

    async deleteMany(keys: string[]): Promise<void> {
        for (const key of keys) {
            await this.delete(key);
        }
    }

    async listKeys(prefix: string): Promise<string[]> {
        // Walk the deepest directory the prefix fully names, then filter by the full prefix.
        const objectsRoot = join(this.root, 'objects');
        const prefixSegments = prefix ? keySegments(prefix, true) : [];
        const dirSegments = prefix.endsWith('/') ? prefixSegments : prefixSegments.slice(0, -1);
        const start = join(objectsRoot, ...dirSegments);

        const keys: string[] = [];
        const walk = async (dir: string) => {
            let entries;
            try {
                entries = await readdir(dir, { withFileTypes: true });
            } catch (error) {
                if (isEnoent(error)) return;
                throw error;
            }
            for (const entry of entries) {
                const abs = join(dir, entry.name);
                if (entry.isDirectory()) {
                    await walk(abs);
                } else if (entry.isFile()) {
                    const key = abs.slice(objectsRoot.length + 1).split(sep).join('/');
                    if (key.startsWith(prefix)) keys.push(key);
                }
            }
        };
        await walk(start);
        return keys.sort();
    }

    async deletePrefix(prefix: string): Promise<void> {
        await this.deleteMany(await this.listKeys(prefix));
    }

    private async readContentType(key: string): Promise<string | null> {
        try {
            const meta = JSON.parse(await readFile(this.metaPath(key), 'utf8'));
            if (typeof meta?.contentType === 'string' && meta.contentType) return meta.contentType;
        } catch {
            // Missing or unreadable metadata: fall back to the key's extension.
        }
        return contentTypeFromKey(key);
    }
}

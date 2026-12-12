/**
 * Serves locally stored media under /cdn/<key> when no media bucket is
 * configured (BUCKET_S3_ENDPOINT unset). Stands in for https://cdn.<BASE_DOMAIN>.
 * Supports Range requests (video seeking), ETag and Last-Modified via sendFile.
 */
import type { Request, Response } from 'express';
import { getMediaStorage, LocalObjectStore } from '../lib/storage';
import { logCaught } from '../lib/story-log';

export const CDN_ROUTE_PREFIX = '/cdn';

export async function cdnHandler(req: Request, res: Response) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        return res.status(405).set('Allow', 'GET, HEAD').end();
    }

    const storage = getMediaStorage();
    if (!(storage instanceof LocalObjectStore)) {
        return res.status(404).json({ error: 'Not found' });
    }

    let key: string;
    let filePath: string;
    try {
        key = req.path.replace(/^\/+/, '').split('/').map((segment) => decodeURIComponent(segment)).join('/');
        filePath = storage.objectPath(key);
    } catch {
        return res.status(400).json({ error: 'Invalid path' });
    }

    try {
        const info = await storage.head(key);
        if (!info) {
            return res.status(404).json({ error: 'File not found' });
        }

        res.setHeader('Content-Type', info.contentType || 'application/octet-stream');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.sendFile(filePath, {
            maxAge: '365d',
            immutable: true,
            dotfiles: 'allow',
        }, (error) => {
            if (error && !res.headersSent) {
                logCaught('Local CDN read failed', error, { key });
                res.status(500).json({ error: 'Failed to retrieve file' });
            }
        });
    } catch (error) {
        logCaught('Local CDN read failed', error, { key });
        if (!res.headersSent) res.status(500).json({ error: 'Failed to retrieve file' });
    }
}

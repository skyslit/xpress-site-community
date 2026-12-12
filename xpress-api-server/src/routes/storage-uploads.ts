/**
 * Receives browser uploads when media uses the local store (no BUCKET_S3_ENDPOINT).
 * Stands in for the S3 presigned PUT: the URL comes from createMediaUploadUrl()
 * and carries a signed, short-lived grant for one key, content type and size.
 */
import express from 'express';
import { Transform } from 'node:stream';
import { getMediaStorage, LocalObjectStore } from '../lib/storage';
import { LOCAL_UPLOAD_ROUTE_PREFIX, verifyLocalUploadToken } from '../lib/storage/upload-url';

const router = express.Router();

router.put(`${LOCAL_UPLOAD_ROUTE_PREFIX}/:token`, async (req, res) => {
    const storage = getMediaStorage();
    if (!(storage instanceof LocalObjectStore)) {
        return res.status(404).json({ error: 'Not found' });
    }

    const grant = verifyLocalUploadToken(req.params.token);
    if (!grant) {
        return res.status(403).json({ error: 'Upload URL is invalid or expired' });
    }

    const contentType = String(req.headers['content-type'] || '').split(';')[0].trim();
    if (contentType !== grant.contentType) {
        return res.status(400).json({ error: 'Content-Type does not match the upload URL' });
    }

    const declaredLength = Number(req.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength !== grant.contentLength) {
        return res.status(400).json({ error: 'Content-Length does not match the upload URL' });
    }

    // Stop reading as soon as the body exceeds the granted size.
    let received = 0;
    const limiter = new Transform({
        transform(chunk, _encoding, callback) {
            received += chunk.length;
            if (received > grant.contentLength) {
                callback(new Error('Upload exceeds the granted size'));
                return;
            }
            callback(null, chunk);
        },
    });

    try {
        await storage.put(grant.key, req.pipe(limiter), {
            contentType: grant.contentType,
            contentLength: grant.contentLength,
        });
        return res.status(200).end();
    } catch (error) {
        console.error('Local media upload failed:', grant.key, error);
        if (!res.headersSent) {
            res.status(400).json({ error: 'Upload failed' });
        }
    }
});

export default router;

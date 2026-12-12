/**
 * Browser upload URLs for media objects (api-server only).
 *
 * With S3 this is a presigned PUT straight to the bucket. With the local store
 * it is a short-lived signed path on this server, `/api/storage/v1/uploads/<token>`,
 * handled by routes/storage-uploads.ts. The path is relative: xpress-web resolves
 * it against its API base URL.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getMediaStorage, S3ObjectStore } from './index';

export const LOCAL_UPLOAD_ROUTE_PREFIX = '/api/storage/v1/uploads';

export type UploadUrlInput = {
    key: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
};

export type LocalUploadGrant = {
    key: string;
    contentType: string;
    contentLength: number;
    expiresAt: number;
};

function getSigningSecret(): string {
    const secret = (process.env.JWT_SECRET || '').trim();
    if (!secret) throw new Error('JWT_SECRET is not configured (needed to sign local upload URLs)');
    return secret;
}

function sign(payload: string): string {
    return createHmac('sha256', getSigningSecret()).update(`storage-upload:${payload}`).digest('base64url');
}

export async function createMediaUploadUrl(input: UploadUrlInput): Promise<string> {
    const storage = getMediaStorage();

    if (storage instanceof S3ObjectStore) {
        return getSignedUrl(
            storage.client,
            new PutObjectCommand({
                Bucket: storage.bucket,
                Key: input.key,
                ContentType: input.contentType,
                ContentLength: input.contentLength,
            }),
            { expiresIn: input.expiresInSeconds },
        );
    }

    const grant: LocalUploadGrant = {
        key: input.key,
        contentType: input.contentType,
        contentLength: input.contentLength,
        expiresAt: Date.now() + input.expiresInSeconds * 1000,
    };
    const payload = Buffer.from(JSON.stringify(grant)).toString('base64url');
    return `${LOCAL_UPLOAD_ROUTE_PREFIX}/${payload}.${sign(payload)}`;
}

/** Returns the grant for a valid, unexpired token; null otherwise. */
export function verifyLocalUploadToken(token: string): LocalUploadGrant | null {
    const [payload, signature, extra] = String(token || '').split('.');
    if (!payload || !signature || extra !== undefined) return null;

    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

    let grant: LocalUploadGrant;
    try {
        grant = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    } catch {
        return null;
    }
    if (
        typeof grant?.key !== 'string' ||
        typeof grant.contentType !== 'string' ||
        typeof grant.contentLength !== 'number' ||
        typeof grant.expiresAt !== 'number' ||
        grant.expiresAt < Date.now()
    ) {
        return null;
    }
    return grant;
}

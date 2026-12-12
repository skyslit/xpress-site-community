import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { getDb } from './db';

/**
 * Site API keys. The dashboard (xpress-api-server) issues them and stores only a hash in
 * `site_api_keys`; this module recognises and validates them on incoming requests.
 */

export const API_KEY_COLLECTION = 'site_api_keys';
/** Every key starts with this, so leaked keys are easy to spot and never confused with a JWT. */
export const API_KEY_PREFIX = 'xpk_';
export const API_KEY_HEADER = 'x-api-key';
/** How often `lastUsedAt` is written for a key in steady use. */
const LAST_USED_WRITE_INTERVAL_MS = 60 * 1000;
const MAX_KEY_LENGTH = 256;

export type ApiKeyPayload = {
    keyId: string;
    siteId: string;
    /** The site owner who created the key; the key works only while they still own the site. */
    createdByUserId: string;
    expiresAt: Date;
};

export function hashApiKey(rawKey: string): string {
    return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

export function isApiKeyFormat(value: unknown): value is string {
    return typeof value === 'string'
        && value.startsWith(API_KEY_PREFIX)
        && value.length > API_KEY_PREFIX.length
        && value.length <= MAX_KEY_LENGTH;
}

/** Reads a key from `X-API-Key: xpk_…` or `Authorization: Bearer xpk_…`; null when the request carries none. */
export function extractApiKey(headers: any): string | null {
    const fromHeader = headers?.[API_KEY_HEADER];
    if (isApiKeyFormat(fromHeader)) {
        return fromHeader;
    }

    const authorization = headers?.['authorization'];
    if (typeof authorization === 'string' && authorization.startsWith('Bearer ')) {
        const token = authorization.slice('Bearer '.length).trim();
        if (isApiKeyFormat(token)) {
            return token;
        }
    }

    return null;
}

async function creatorStillOwnsSite(userId: string, siteId: string): Promise<boolean> {
    if (!ObjectId.isValid(userId) || !ObjectId.isValid(siteId)) {
        return false;
    }

    const db = await getDb();
    const siteObjectId = ObjectId.createFromHexString(siteId);

    // Same two sources of ownership as getSiteAccesses(), fetched together to save round trips.
    const [user, mapped, ownedById] = await Promise.all([
        db.collection('users').findOne(
            { _id: ObjectId.createFromHexString(userId) },
            { projection: { email: 1, loginBlocked: 1 } },
        ),
        db.collection('site_user_roles').findOne(
            { userId, siteId, roles: 'owner' },
            { projection: { _id: 1 } },
        ),
        db.collection('sites').findOne(
            { _id: siteObjectId, 'access.userId': userId },
            { projection: { _id: 1 } },
        ),
    ]);
    if (!user || user.loginBlocked === true) {
        return false;
    }
    if (mapped || ownedById) {
        return true;
    }

    // Older sites record the owner by email only.
    if (!user.email) {
        return false;
    }
    const ownedByEmail = await db.collection('sites').findOne(
        { _id: siteObjectId, 'access.email': user.email },
        { projection: { _id: 1 } },
    );
    return Boolean(ownedByEmail);
}

/**
 * Returns the key's payload when it exists, is not revoked or expired, and its creator still
 * owns the site; null otherwise. Callers should not reveal which of these failed.
 */
export async function validateApiKey(rawKey: string): Promise<ApiKeyPayload | null> {
    if (!isApiKeyFormat(rawKey)) {
        return null;
    }

    const db = await getDb();
    const now = new Date();
    const doc = await db.collection(API_KEY_COLLECTION).findOne({
        keyHash: hashApiKey(rawKey),
        revokedAt: null,
        expiresAt: { $gt: now },
    });
    if (!doc) {
        return null;
    }

    const siteId = String(doc.siteId);
    const createdByUserId = String(doc.createdByUserId);
    if (!(await creatorStillOwnsSite(createdByUserId, siteId))) {
        return null;
    }

    return {
        keyId: String(doc._id),
        siteId,
        createdByUserId,
        expiresAt: doc.expiresAt,
    };
}

/** Records use without a write on every request; failures are logged, never thrown. */
export function touchApiKeyLastUsed(keyId: string): void {
    const now = new Date();
    getDb()
        .then((db) => db.collection(API_KEY_COLLECTION).updateOne(
            {
                _id: ObjectId.createFromHexString(keyId),
                $or: [
                    { lastUsedAt: null },
                    { lastUsedAt: { $lt: new Date(now.getTime() - LAST_USED_WRITE_INTERVAL_MS) } },
                ],
            },
            { $set: { lastUsedAt: now } },
        ))
        .catch((error) => {
            console.error('Failed to record API key use', error);
        });
}

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { checkAccess, expressAuthMiddleware, type AccessControlRule } from '../src/access-control';
import { API_KEY_COLLECTION, extractApiKey, hashApiKey, validateApiKey } from '../src/api-keys';
import { getDb } from '../src/db';
import { createUserIfNotExists, createUserSession } from '../src/session';
import { waitFor } from './helpers';
import { useStateReset } from './reset';

const DAY_MS = 24 * 60 * 60 * 1000;

const exposed: AccessControlRule[] = [
    { urlPath: '*', access: 'authorized', requiredRoles: ['products'], allowApiKey: true },
];

function request(path: string, method = 'GET', headers: Record<string, string> = {}) {
    return { url: `http://app.test${path}`, method, headers };
}

async function ownedSite() {
    const user = await createUserIfNotExists(`${crypto.randomUUID()}@example.com`);
    const userId = String(user?._id);
    const siteId = new ObjectId();
    const db = await getDb();
    await db.collection('sites').insertOne({
        _id: siteId,
        access: [{ email: user?.email, userId }],
        createdAt: new Date(),
    });
    return { userId, siteId: siteId.toHexString() };
}

async function issueKey(siteId: string, userId: string, overrides: Record<string, unknown> = {}) {
    const rawKey = `xpk_${crypto.randomBytes(32).toString('base64url')}`;
    const db = await getDb();
    const _id = new ObjectId();
    await db.collection(API_KEY_COLLECTION).insertOne({
        _id,
        siteId: ObjectId.createFromHexString(siteId),
        description: 'test',
        keyHash: hashApiKey(rawKey),
        keyPreview: rawKey.slice(0, 12),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * DAY_MS),
        lastUsedAt: null,
        revokedAt: null,
        revokedByUserId: null,
        createdByUserId: userId,
        createdByEmail: null,
        ...overrides,
    });
    return { rawKey, keyId: _id.toHexString() };
}

describe('api keys', function () {
    useStateReset();

    it('reads keys from X-API-Key or a Bearer xpk_ token only', function () {
        assert.equal(extractApiKey({ 'x-api-key': 'xpk_abc' }), 'xpk_abc');
        assert.equal(extractApiKey({ authorization: 'Bearer xpk_abc' }), 'xpk_abc');
        assert.equal(extractApiKey({ authorization: 'Bearer eyJhbGciOi.jwt.value' }), null);
        assert.equal(extractApiKey({ 'x-api-key': 'not-a-key' }), null);
        assert.equal(extractApiKey({ 'x-api-key': 'xpk_' }), null);
        assert.equal(extractApiKey({}), null);
    });

    it('validates live keys and refuses revoked, expired, unknown and orphaned ones', async function () {
        const { userId, siteId } = await ownedSite();
        const live = await issueKey(siteId, userId);
        const revoked = await issueKey(siteId, userId, { revokedAt: new Date() });
        const expired = await issueKey(siteId, userId, { expiresAt: new Date(Date.now() - 1000) });

        const payload = await validateApiKey(live.rawKey);
        assert.equal(payload?.siteId, siteId);
        assert.equal(payload?.keyId, live.keyId);
        assert.equal(payload?.createdByUserId, userId);

        assert.equal(await validateApiKey(revoked.rawKey), null);
        assert.equal(await validateApiKey(expired.rawKey), null);
        assert.equal(await validateApiKey('xpk_unknown'), null);

        // The key stops working once its creator no longer owns the site.
        const db = await getDb();
        await db.collection('sites').updateOne(
            { _id: ObjectId.createFromHexString(siteId) },
            { $set: { access: [] } },
        );
        assert.equal(await validateApiKey(live.rawKey), null);
    });

    it('stops working when the creator is blocked', async function () {
        const { userId, siteId } = await ownedSite();
        const { rawKey } = await issueKey(siteId, userId);
        const db = await getDb();
        await db.collection('users').updateOne(
            { _id: ObjectId.createFromHexString(userId) },
            { $set: { loginBlocked: true } },
        );
        assert.equal(await validateApiKey(rawKey), null);
    });

    it('accepts owners recorded through site_user_roles', async function () {
        const user = await createUserIfNotExists(`${crypto.randomUUID()}@example.com`);
        const userId = String(user?._id);
        const siteId = new ObjectId().toHexString();
        const db = await getDb();
        await db.collection('site_user_roles').insertOne({ userId, siteId, roles: ['owner'] });
        const { rawKey } = await issueKey(siteId, userId);
        assert.equal((await validateApiKey(rawKey))?.siteId, siteId);
    });

    it('authorises opted-in rules for the key\'s own site', async function () {
        const { userId, siteId } = await ownedSite();
        const { rawKey, keyId } = await issueKey(siteId, userId);

        const viaHeader = await checkAccess(exposed, request(`/products?siteId=${siteId}`, 'GET', { 'x-api-key': rawKey }));
        assert.equal(viaHeader.allowed, true);
        assert.equal(viaHeader.apiKeyPayload?.keyId, keyId);
        assert.equal(viaHeader.tokenPayload, null);

        const viaBearer = await checkAccess(exposed, request(`/products?siteId=${siteId}`, 'GET', { authorization: `Bearer ${rawKey}` }));
        assert.equal(viaBearer.allowed, true);

        const db = await getDb();
        await waitFor(async () => {
            const doc = await db.collection(API_KEY_COLLECTION).findOne({ _id: ObjectId.createFromHexString(keyId) });
            return doc?.lastUsedAt instanceof Date;
        });
    });

    it('refuses keys on rules that do not opt in, or that are owner-only or not site scoped', async function () {
        const { userId, siteId } = await ownedSite();
        const { rawKey } = await issueKey(siteId, userId);
        const headers = { 'x-api-key': rawKey };
        const path = `/products?siteId=${siteId}`;

        const notOptedIn = await checkAccess(
            [{ urlPath: '*', access: 'authorized', requiredRoles: ['products'] }],
            request(path, 'GET', headers),
        );
        assert.equal(notOptedIn.allowed, false);
        assert.equal(notOptedIn.status, 403);

        const ownerOnly = await checkAccess(
            [{ urlPath: '*', access: 'authorized', requiredRoles: ['owner'], allowApiKey: true }],
            request(path, 'GET', headers),
        );
        assert.equal(ownerOnly.status, 403);

        const authenticatedOnly = await checkAccess(
            [{ urlPath: '*', access: 'authenticated', allowApiKey: true }],
            request(path, 'GET', headers),
        );
        assert.equal(authenticatedOnly.status, 403);

        // Public rules stay public whatever the request carries.
        const publicRule = await checkAccess([{ urlPath: '*', access: 'public' }], request(path, 'GET', headers));
        assert.equal(publicRule.allowed, true);
    });

    it('confines a key to its own site and to requests without user ids', async function () {
        const { userId, siteId } = await ownedSite();
        const other = await ownedSite();
        const { rawKey } = await issueKey(siteId, userId);
        const headers = { 'x-api-key': rawKey };

        const otherSite = await checkAccess(exposed, request(`/products?siteId=${other.siteId}`, 'GET', headers));
        assert.equal(otherSite.status, 403);

        const mixedSites = await checkAccess(exposed, request(`/sites/${siteId}/products?siteId=${other.siteId}`, 'GET', headers));
        assert.equal(mixedSites.status, 403);

        const noSite = await checkAccess(exposed, request('/products', 'GET', headers));
        assert.equal(noSite.status, 400);

        const withUser = await checkAccess(exposed, request(`/products?siteId=${siteId}`, 'GET', { ...headers, 'x-user-id': userId }));
        assert.equal(withUser.status, 403);
    });

    it('answers 401 for a bad key instead of falling back to user auth', async function () {
        const { siteId } = await ownedSite();
        const result = await checkAccess(exposed, request(`/products?siteId=${siteId}`, 'GET', { 'x-api-key': 'xpk_wrong' }));
        assert.equal(result.allowed, false);
        assert.equal(result.status, 401);
        assert.equal(result.message, 'Invalid or expired API key');
    });

    it('leaves user tokens working on opted-in rules', async function () {
        const { siteId } = await ownedSite();
        const db = await getDb();
        const site = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) });
        const session = await createUserSession(String(site?.access[0].email));
        const result = await checkAccess(exposed, request(`/products?siteId=${siteId}`, 'GET', { authorization: session.accessToken }));
        assert.equal(result.allowed, true);
        assert.ok(result.tokenPayload);
        assert.equal(result.apiKeyPayload, undefined);
    });

    it('passes the key payload through the express middleware', async function () {
        const { userId, siteId } = await ownedSite();
        const { rawKey, keyId } = await issueKey(siteId, userId);
        const req: any = { url: `/products?siteId=${siteId}`, method: 'GET', headers: { 'x-api-key': rawKey } };
        let nextCalled = false;
        await expressAuthMiddleware(exposed)(req, {}, () => { nextCalled = true; });
        assert.equal(nextCalled, true);
        assert.equal(req.__xpressAccessResult.apiKeyPayload.keyId, keyId);
    });
});

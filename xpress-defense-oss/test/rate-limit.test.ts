import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { checkAccess, expressAuthMiddleware, type AccessControlRule } from '../src/access-control';
import { API_KEY_COLLECTION, hashApiKey } from '../src/api-keys';
import { getDb } from '../src/db';
import { getApiRateLimits, resetApiRateLimiters } from '../src/rate-limit';
import { closeRedis } from '../src/redis';
import { createUserIfNotExists, createUserSession } from '../src/session';
import { useStateReset } from './reset';

const exposed: AccessControlRule[] = [
    { urlPath: '*', access: 'authorized', requiredRoles: ['products'], allowApiKey: true },
];

async function ownedSite() {
    const user = await createUserIfNotExists(`${crypto.randomUUID()}@example.com`);
    const userId = String(user?._id);
    const siteId = new ObjectId();
    const db = await getDb();
    await db.collection('sites').insertOne({ _id: siteId, access: [{ email: user?.email, userId }] });
    return { userId, email: String(user?.email), siteId: siteId.toHexString() };
}

async function issueKey(siteId: string, userId: string) {
    const rawKey = `xpk_${crypto.randomBytes(32).toString('base64url')}`;
    const db = await getDb();
    await db.collection(API_KEY_COLLECTION).insertOne({
        siteId: ObjectId.createFromHexString(siteId),
        keyHash: hashApiKey(rawKey),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        lastUsedAt: null,
        revokedAt: null,
        createdByUserId: userId,
    });
    return rawKey;
}

function call(siteId: string, rawKey: string) {
    return checkAccess(exposed, {
        url: `http://app.test/products?siteId=${siteId}`,
        method: 'GET',
        headers: { 'x-api-key': rawKey },
    });
}

function headerRes() {
    const headers: Record<string, string> = {};
    return {
        headers,
        statusCode: 0,
        body: null as unknown,
        setHeader(name: string, value: string) { headers[name] = value; },
        status(code: number) { this.statusCode = code; return this; },
        json(body: unknown) { this.body = body; return this; },
    };
}

describe('api key rate limits', function () {
    useStateReset();

    const saved = { perKey: process.env.API_RATE_LIMIT_PER_KEY, perSite: process.env.API_RATE_LIMIT_PER_SITE };
    function setLimits(perKey: number, perSite: number) {
        process.env.API_RATE_LIMIT_PER_KEY = String(perKey);
        process.env.API_RATE_LIMIT_PER_SITE = String(perSite);
        resetApiRateLimiters();
    }
    afterEach(function () {
        for (const [name, value] of [['API_RATE_LIMIT_PER_KEY', saved.perKey], ['API_RATE_LIMIT_PER_SITE', saved.perSite]] as const) {
            if (value === undefined) delete process.env[name]; else process.env[name] = value;
        }
        resetApiRateLimiters();
    });

    it('defaults to 120 per key and 300 per site each minute, and reads overrides', function () {
        delete process.env.API_RATE_LIMIT_PER_KEY;
        delete process.env.API_RATE_LIMIT_PER_SITE;
        assert.deepEqual(getApiRateLimits(), { perKey: 120, perSite: 300, windowSeconds: 60 });

        process.env.API_RATE_LIMIT_PER_KEY = '50';
        process.env.API_RATE_LIMIT_PER_SITE = 'nonsense';
        assert.deepEqual(getApiRateLimits(), { perKey: 50, perSite: 300, windowSeconds: 60 });
    });

    it('counts down per key and answers 429 with a retry time once used up', async function () {
        setLimits(3, 100);
        const { userId, siteId } = await ownedSite();
        const key = await issueKey(siteId, userId);

        const remaining: number[] = [];
        for (let i = 0; i < 3; i++) {
            const result = await call(siteId, key);
            assert.equal(result.allowed, true);
            assert.equal(result.rateLimit?.limit, 3);
            remaining.push(result.rateLimit!.remaining);
        }
        assert.deepEqual(remaining, [2, 1, 0]);

        const limited = await call(siteId, key);
        assert.equal(limited.allowed, false);
        assert.equal(limited.status, 429);
        assert.ok(limited.retryAfterSeconds! >= 1 && limited.retryAfterSeconds! <= 60);
        assert.match(String(limited.message), /Rate limit exceeded/);
    });

    it('keeps each key\'s count separate and caps the whole site', async function () {
        setLimits(3, 4);
        const { userId, siteId } = await ownedSite();
        const first = await issueKey(siteId, userId);
        const second = await issueKey(siteId, userId);

        for (let i = 0; i < 3; i++) {
            assert.equal((await call(siteId, first)).allowed, true);
        }
        assert.equal((await call(siteId, first)).status, 429);

        // A second key has its own count, but the site allows only 4 in all.
        const fourth = await call(siteId, second);
        assert.equal(fourth.allowed, true);
        assert.equal(fourth.rateLimit?.limit, 4, 'reports the site limit once it is the closer one');
        assert.equal(fourth.rateLimit?.remaining, 0);
        assert.equal((await call(siteId, second)).status, 429);

        // Other sites are unaffected.
        const other = await ownedSite();
        assert.equal((await call(other.siteId, await issueKey(other.siteId, other.userId))).allowed, true);
    });

    it('does not count requests that fail authentication or site checks', async function () {
        setLimits(2, 100);
        const { userId, siteId } = await ownedSite();
        const other = await ownedSite();
        const key = await issueKey(siteId, userId);

        assert.equal((await call(other.siteId, key)).status, 403);
        assert.equal((await call(other.siteId, key)).status, 403);
        const result = await call(siteId, key);
        assert.equal(result.allowed, true);
        assert.equal(result.rateLimit?.remaining, 1);
    });

    it('leaves dashboard user tokens unlimited', async function () {
        setLimits(1, 1);
        const { email, siteId } = await ownedSite();
        const session = await createUserSession(email);
        for (let i = 0; i < 3; i++) {
            const result = await checkAccess(exposed, {
                url: `http://app.test/products?siteId=${siteId}`,
                method: 'GET',
                headers: { authorization: session.accessToken },
            });
            assert.equal(result.allowed, true);
            assert.equal(result.rateLimit, undefined);
        }
    });

    it('falls back to per-instance memory counters when Redis is unavailable', async function () {
        setLimits(2, 100);
        const { userId, siteId } = await ownedSite();
        const key = await issueKey(siteId, userId);

        const redisUrl = process.env.REDIS_URL;
        await closeRedis();
        delete process.env.REDIS_URL;
        const silenced = console.error;
        console.error = () => {};
        try {
            assert.equal((await call(siteId, key)).allowed, true);
            assert.equal((await call(siteId, key)).allowed, true);
            assert.equal((await call(siteId, key)).status, 429);
        } finally {
            console.error = silenced;
            process.env.REDIS_URL = redisUrl;
        }
    });

    it('sends RateLimit headers, and Retry-After with the 429', async function () {
        setLimits(1, 100);
        const { userId, siteId } = await ownedSite();
        const key = await issueKey(siteId, userId);
        const middleware = expressAuthMiddleware(exposed);
        const req = () => ({ url: `/products?siteId=${siteId}`, method: 'GET', headers: { 'x-api-key': key }, body: {} });

        const ok = headerRes();
        let nextCalls = 0;
        await middleware(req(), ok, () => { nextCalls++; });
        assert.equal(nextCalls, 1);
        assert.equal(ok.headers['RateLimit-Limit'], '1');
        assert.equal(ok.headers['RateLimit-Remaining'], '0');
        assert.ok(Number(ok.headers['RateLimit-Reset']) >= 1);
        assert.equal(ok.headers['Retry-After'], undefined);

        const limited = headerRes();
        await middleware(req(), limited, () => { nextCalls++; });
        assert.equal(nextCalls, 1);
        assert.equal(limited.statusCode, 429);
        assert.ok(Number(limited.headers['Retry-After']) >= 1);
    });
});

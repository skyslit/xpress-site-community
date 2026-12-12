import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import {
    attachSiteRoles,
    checkAccess,
    dettachSiteRoles,
    exactIdsFromReq,
    expressAuthMiddleware,
    getInternalSecretKey,
    getSiteAccesses,
    getSiteUsers,
    verifyInternalSecretKey,
} from '../src/access-control';
import { getDb } from '../src/db';
import { createUserIfNotExists, createUserSession, validateAccessToken } from '../src/session';
import { pauseForInvalidation } from './helpers';
import { useStateReset } from './reset';

describe('access control', function () {
    useStateReset();

    it('reads and checks the internal secret', function () {
        assert.equal(getInternalSecretKey(), process.env.INTERNAL_SECRET_KEY);
        assert.equal(verifyInternalSecretKey(String(process.env.INTERNAL_SECRET_KEY)), true);
        assert.equal(verifyInternalSecretKey('nope'), false);

        const previous = process.env.INTERNAL_SECRET_KEY;
        delete process.env.INTERNAL_SECRET_KEY;
        try {
            assert.throws(() => getInternalSecretKey(), /INTERNAL_SECRET_KEY is not available/);
        } finally {
            process.env.INTERNAL_SECRET_KEY = previous;
        }
    });

    it('collects site and user ids from the request', function () {
        const ids = exactIdsFromReq({
            url: 'http://app.test/sites/abc/sites/store?siteId=from-query',
            headers: {
                'x-user-id': 'user-1',
                'x-user-email': 'a@example.com',
            },
        }, {
            siteId: 'from-body',
        }, {
            siteId: ['from-form'],
        });

        assert.deepEqual(ids.siteIds.sort(), ['abc', 'from-body', 'from-form', 'from-query']);
        assert.equal(ids.userId, 'user-1');
        assert.equal(ids.userEmail, 'a@example.com');
    });

    it('rejects unsupported site id and user id input', function () {
        assert.throws(() => exactIdsFromReq({
            url: 'http://app.test/page?siteids=a',
            headers: {},
        }), /siteids found/);

        assert.throws(() => exactIdsFromReq({
            url: 'http://app.test/page',
            headers: {},
        }, { siteId: 5 }), /unknown type of siteid/);

        assert.throws(() => exactIdsFromReq({
            url: 'http://app.test/page',
            headers: { 'x-user-id': 'one' },
        }, { userId: 'two' }), /multiple user ids found/);
    });

    it('returns role mappings and owner access for a user', async function () {
        const user = await createUserIfNotExists('owner@example.com');
        const userId = String(user?._id);
        const mappedSite = new ObjectId();
        const ownedSite = new ObjectId();
        const db = await getDb();
        await db.collection('site_user_roles').insertOne({
            userId,
            siteId: mappedSite.toHexString(),
            roles: ['editor'],
        });
        await db.collection('sites').insertOne({
            _id: ownedSite,
            access: [{ email: user?.email, userId }],
        });

        await assert.rejects(() => getSiteAccesses(new ObjectId().toHexString()), /User not found/);

        const accesses = await getSiteAccesses(userId);
        const mapped = accesses.find((access) => access.siteId === mappedSite.toHexString());
        const owned = accesses.find((access) => access.siteId === ownedSite.toHexString());
        assert.deepEqual(mapped?.roles, ['editor']);
        assert.deepEqual(owned?.roles, ['owner']);
    });

    it('merges role mappings and owner access for a site', async function () {
        const user = await createUserIfNotExists('member@example.com');
        const userId = String(user?._id);
        const siteId = new ObjectId();
        const db = await getDb();
        await db.collection('sites').insertOne({
            _id: siteId,
            access: [{ email: user?.email }],
        });
        await db.collection('site_user_roles').insertOne({
            userId,
            siteId: siteId.toHexString(),
            roles: ['editor'],
        });

        await assert.rejects(() => getSiteUsers(new ObjectId().toHexString()), /Site not found/);

        const users = await getSiteUsers(siteId.toHexString());
        assert.equal(users.length, 1);
        assert.equal(users[0]?.userId, userId);
        assert.equal(users[0]?.email, 'member@example.com');
        assert.deepEqual(users[0]?.roles, ['editor', 'owner']);
    });

    it('adds and removes site roles and invalidates the user access token', async function () {
        const user = await createUserIfNotExists('roles@example.com');
        const userId = String(user?._id);
        const siteId = new ObjectId().toHexString();
        const db = await getDb();
        await db.collection('sites').insertOne({ _id: ObjectId.createFromHexString(siteId) });

        await assert.rejects(() => attachSiteRoles(new ObjectId().toHexString(), userId, ['editor']), /Site not found/);
        await assert.rejects(() => attachSiteRoles(siteId, new ObjectId().toHexString(), ['editor']), /User not found/);
        await assert.rejects(() => attachSiteRoles(siteId, userId, []), /At least one role is required/);

        const session = await createUserSession('roles@example.com');
        await pauseForInvalidation();
        await attachSiteRoles(siteId, userId, ['editor']);
        await attachSiteRoles(siteId, userId, ['manager']);
        const mapping = await db.collection('site_user_roles').findOne({ siteId, userId });
        assert.deepEqual([...(mapping?.roles || [])].sort(), ['editor', 'manager']);
        assert.equal(await validateAccessToken(session.accessToken), null);

        const nextSession = await createUserSession('roles@example.com');
        await pauseForInvalidation();
        await dettachSiteRoles(siteId, userId, ['manager']);
        const remaining = await db.collection('site_user_roles').findOne({ siteId, userId });
        assert.deepEqual(remaining?.roles, ['editor']);
        assert.equal(await validateAccessToken(nextSession.accessToken), null);

        await dettachSiteRoles(siteId, userId, ['editor']);
        assert.equal(await db.collection('site_user_roles').findOne({ siteId, userId }), null);
    });

    it('evaluates public, authenticated, and authorized rules', async function () {
        const owner = await sessionFor(['editor'], true);
        const manager = await sessionFor(['manager']);
        const editor = await sessionFor(['editor']);

        const denied = await checkAccess([{
            urlPath: '/private',
            access: 'authenticated',
        }], request('/missing', 'GET'));
        assert.equal(denied.allowed, false);
        assert.equal(denied.message, 'This resource is protected');

        const pub = await checkAccess([{
            urlPath: '/open',
            access: 'public',
            methods: ['post'],
        }], request('/open', 'HEAD'));
        assert.equal(pub.allowed, true);

        const wrongMethod = await checkAccess([{
            urlPath: '/open',
            access: 'public',
            methods: ['post'],
        }], request('/open', 'GET'));
        assert.equal(wrongMethod.allowed, false);

        const anonymous = await checkAccess([{
            urlPath: '/account',
            access: 'authenticated',
        }], request('/account', 'GET'));
        assert.equal(anonymous.status, 401);

        const authed = await checkAccess([{
            urlPath: '/account',
            access: 'authenticated',
        }], request('/account', 'GET', owner.token));
        assert.equal(authed.allowed, true);
        assert.equal(authed.tokenPayload?.userId, owner.userId);

        const userMismatch = await checkAccess([{
            urlPath: '/account',
            access: 'authenticated',
        }], request('/account', 'GET', owner.token), { userId: new ObjectId().toHexString() });
        assert.equal(userMismatch.status, 403);
        assert.equal(userMismatch.message, 'Unauthorized user id');

        const emailMismatch = await checkAccess([{
            urlPath: '/account',
            access: 'authenticated',
        }], request('/account', 'GET', owner.token, { 'x-user-email': 'other@example.com' }));
        assert.equal(emailMismatch.status, 403);
        assert.equal(emailMismatch.message, 'Unauthorized user email');

        const missingSite = await checkAccess([{
            urlPath: '/sites',
            access: 'authorized',
        }], request('/sites', 'GET', owner.token));
        assert.equal(missingSite.message, 'Site ID is required to evaluate access');

        const ownerAllowed = await checkAccess([{
            urlPath: `/sites/${owner.siteId}`,
            access: 'authorized',
            requiredRoles: ['owner'],
        }], request(`/sites/${owner.siteId}`, 'GET', owner.token));
        assert.equal(ownerAllowed.allowed, true);

        const managerBlockedFromOwner = await checkAccess([{
            urlPath: `/sites/${manager.siteId}`,
            access: 'authorized',
            requiredRoles: ['owner'],
        }], request(`/sites/${manager.siteId}`, 'GET', manager.token));
        assert.equal(managerBlockedFromOwner.status, 403);

        const managerAllowed = await checkAccess([{
            urlPath: `/sites/${manager.siteId}`,
            access: 'authorized',
            requiredRoles: ['editor'],
        }], request(`/sites/${manager.siteId}`, 'GET', manager.token));
        assert.equal(managerAllowed.allowed, true);

        const roleMatch = await checkAccess([{
            urlPath: `/sites/${editor.siteId}`,
            access: 'authorized',
            requiredRoles: ['editor'],
        }], request(`/sites/${editor.siteId}`, 'GET', editor.token));
        assert.equal(roleMatch.allowed, true);

        const roleMiss = await checkAccess([{
            urlPath: `/sites/${editor.siteId}`,
            access: 'authorized',
            requiredRoles: ['manager'],
        }], request(`/sites/${editor.siteId}`, 'GET', editor.token));
        assert.equal(roleMiss.status, 403);
    });

    it('bypasses rules for the internal secret and ignores a super admin key', async function () {
        const rule = [{ urlPath: '/admin', access: 'authenticated' as const }];
        const internal = await checkAccess(rule, request('/admin', 'GET', undefined, {
            'x-internal-secret-key': String(process.env.INTERNAL_SECRET_KEY),
        }));
        assert.equal(internal.allowed, true);

        const superAdmin = await checkAccess(rule, request('/admin', 'GET', undefined, {
            'x-super-admin-key': 'test-super-admin-key',
        }));
        assert.equal(superAdmin.allowed, false);
        assert.equal(superAdmin.status, 401);
    });

    it('expressAuthMiddleware calls next or writes the denial', async function () {
        const middleware = expressAuthMiddleware([
            { urlPath: '/open', access: 'public' },
            { urlPath: '/closed', access: 'authenticated' },
        ]);

        let nextCalled = false;
        await middleware({ url: '/open', headers: {}, method: 'GET', body: {} }, fakeRes(), () => {
            nextCalled = true;
        });
        assert.equal(nextCalled, true);

        const res = fakeRes();
        await middleware({ url: '/closed', headers: {}, method: 'GET', body: {} }, res, () => {
            throw new Error('next should not be called');
        });
        assert.equal(res.statusCode, 401);
        assert.deepEqual(res.body, { message: 'Unauthorized' });
    });
});

function request(path: string, method: string, token?: string, headers: Record<string, string> = {}) {
    return {
        url: `http://app.test${path}`,
        method,
        headers: {
            ...headers,
            ...(token ? { authorization: token } : {}),
        },
    };
}

async function sessionFor(roles: string[], owner = false) {
    const user = await createUserIfNotExists(`${crypto.randomUUID()}@example.com`);
    const userId = String(user?._id);
    const siteId = new ObjectId();
    const db = await getDb();
    await db.collection('sites').insertOne({
        _id: siteId,
        access: owner ? [{ email: user?.email, userId }] : [],
        createdAt: new Date(),
    });
    if (roles.length > 0) {
        await db.collection('site_user_roles').insertOne({
            userId,
            siteId: siteId.toHexString(),
            roles,
        });
    }
    const session = await createUserSession(String(user?.email));
    return {
        userId,
        siteId: siteId.toHexString(),
        token: session.accessToken,
    };
}

function fakeRes() {
    return {
        statusCode: 0,
        body: null as unknown,
        status(code: number) {
            this.statusCode = code;
            return this;
        },
        json(body: unknown) {
            this.body = body;
            return this;
        },
    };
}

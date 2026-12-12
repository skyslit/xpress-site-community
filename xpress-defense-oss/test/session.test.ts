import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { jwtVerify } from 'jose';
import { getConfig } from '../src/config';
import { getDb } from '../src/db';
import { getRedisClient } from '../src/redis';
import {
    createMetadataToken,
    createUserIfNotExists,
    createUserSession,
    invalidateAccessToken,
    invalidateAccessTokenByUserId,
    invalidateRefreshToken,
    issueShortLivedToken,
    reissueTokens,
    revokeSessionByToken,
    validateAccessToken,
    validateMetadataToken,
    validateRefreshToken,
} from '../src/session';
import { pauseForInvalidation } from './helpers';
import { useStateReset } from './reset';

describe('sessions', function () {
    useStateReset();

    it('creates a user once from a normalized email', async function () {
        const created = await createUserIfNotExists('  Person@Example.com ');
        const again = await createUserIfNotExists('person@example.com');

        assert.equal(created?.email, 'person@example.com');
        assert.equal(String(again?._id), String(created?._id));
        assert.equal(created?.isVerified, true);
        assert.deepEqual(created?.roles, ['USER']);
        assert.equal(created?.hasOnboarded, false);
        assert.equal(created?.attestedBy, 'xp-def');
    });

    it('rejects a missing or blocked user and otherwise issues tokens that validate', async function () {
        await assert.rejects(() => createUserSession('missing@example.com'), /User not found/);

        const user = await createUserIfNotExists('member@example.com');
        await (await getDb()).collection('users').updateOne({ _id: user?._id }, { $set: { loginBlocked: true } });
        await assert.rejects(() => createUserSession('member@example.com'), /blocked from logging in/);

        await (await getDb()).collection('users').updateOne({ _id: user?._id }, { $set: { loginBlocked: false } });
        const session = await createUserSession('Member@Example.com', 'email', 'web', 'Chrome');
        const access = await validateAccessToken(session.accessToken);
        const refresh = await validateRefreshToken(session.refreshToken);

        assert.equal(access?.email, 'member@example.com');
        assert.equal(access?.userId, String(user?._id));
        assert.deepEqual(access?.roles, ['USER']);
        assert.equal(refresh?.userId, String(user?._id));
        assert.equal(refresh?.sessionId, access?.sessionId);
    });

    it('accepts bearer and encoded access tokens, rejects a refresh token, and honors invalidation', async function () {
        await createUserIfNotExists('bearer@example.com');
        const session = await createUserSession('bearer@example.com');
        const bearer = await validateAccessToken(`Bearer ${encodeURIComponent(session.accessToken)}`);
        assert.equal(bearer?.email, 'bearer@example.com');

        assert.equal(await validateAccessToken(session.refreshToken), null);

        await pauseForInvalidation();
        assert.equal(await invalidateAccessToken(String(bearer?.sessionId)), true);
        assert.equal(await validateAccessToken(session.accessToken), null);
    });

    it('rotates refresh tokens and can keep the refresh token while replacing access', async function () {
        await createUserIfNotExists('rotate@example.com');
        const session = await createUserSession('rotate@example.com');
        await pauseForInvalidation();

        const rotated = await reissueTokens(session.refreshToken);
        assert.notEqual(rotated.refreshToken, session.refreshToken);
        assert.equal(await validateRefreshToken(session.refreshToken), null);
        assert.ok(await validateRefreshToken(rotated.refreshToken));
        assert.ok(await validateAccessToken(rotated.accessToken));

        await pauseForInvalidation();
        const accessOnly = await reissueTokens(rotated.refreshToken, true);
        assert.equal(accessOnly.refreshToken, rotated.refreshToken);
        assert.equal(await validateAccessToken(rotated.accessToken), null);
        assert.ok(await validateAccessToken(accessOnly.accessToken));
        assert.ok(await validateRefreshToken(rotated.refreshToken));
    });

    it('refuses to reissue a revoked session or a blocked user', async function () {
        const user = await createUserIfNotExists('revoked@example.com');
        const session = await createUserSession('revoked@example.com');
        const access = await validateAccessToken(session.accessToken);
        await (await getDb()).collection('user_secure_sessions').updateOne(
            { _id: ObjectId.createFromHexString(String(access?.sessionId)) },
            { $set: { isRevoked: true } },
        );
        await assert.rejects(() => reissueTokens(session.refreshToken), /Session is revoked/);

        await (await getDb()).collection('user_secure_sessions').updateOne(
            { _id: ObjectId.createFromHexString(String(access?.sessionId)) },
            { $set: { isRevoked: false } },
        );
        await (await getDb()).collection('users').updateOne({ _id: user?._id }, { $set: { loginBlocked: true } });
        await assert.rejects(() => reissueTokens(session.refreshToken), /blocked from logging in/);
    });

    it('issues a three-minute token with no session id', async function () {
        const user = await createUserIfNotExists('short@example.com');
        const token = await issueShortLivedToken(String(user?._id));
        const verified = await jwtVerify(token, getConfig().encodedSecret);
        const payload = verified.payload as any;

        assert.equal(payload.sessionId, '<no-session-id>');
        assert.equal(Number(payload.exp) - Number(payload.iat), 180);
        await assert.rejects(() => issueShortLivedToken(new ObjectId().toHexString()), /User not found/);
    });

    it('round-trips metadata tokens and rejects the wrong token type', async function () {
        await createUserIfNotExists('meta@example.com');
        const session = await createUserSession('meta@example.com');
        const token = await createMetadataToken({ cart: 'abc' });
        const metadata = await validateMetadataToken(`Bearer ${encodeURIComponent(token)}`);

        assert.deepEqual(metadata?.metadata, { cart: 'abc' });
        assert.ok(metadata?.tokenExpiry instanceof Date);
        assert.equal(await validateMetadataToken(session.accessToken), null);
    });

    it('writes refresh invalidation keys and revokes the session only when asked', async function () {
        await createUserIfNotExists('keys@example.com');
        const session = await createUserSession('keys@example.com');
        const access = await validateAccessToken(session.accessToken);
        const sessionId = String(access?.sessionId);
        const redis = await getRedisClient();

        await invalidateRefreshToken(sessionId, false);
        const stored = await (await getDb()).collection('user_secure_sessions').findOne({
            _id: ObjectId.createFromHexString(sessionId),
        });
        assert.equal(stored?.isRevoked, false);
        assert.ok(await redis.get(`access_token:invalidated:${sessionId}`));
        assert.ok(await redis.get(`refresh_token:invalidated:${sessionId}`));

        await invalidateRefreshToken(sessionId, true);
        const revoked = await (await getDb()).collection('user_secure_sessions').findOne({
            _id: ObjectId.createFromHexString(sessionId),
        });
        assert.equal(revoked?.isRevoked, true);
    });

    it('invalidates open sessions for a user and revokes a session from its token', async function () {
        await createUserIfNotExists('many@example.com');
        const open = await createUserSession('many@example.com');
        const closed = await createUserSession('many@example.com');
        const openAccess = await validateAccessToken(open.accessToken);
        const closedAccess = await validateAccessToken(closed.accessToken);
        const redis = await getRedisClient();

        await (await getDb()).collection('user_secure_sessions').updateOne(
            { _id: ObjectId.createFromHexString(String(closedAccess?.sessionId)) },
            { $set: { isRevoked: true } },
        );
        await pauseForInvalidation();
        const closedBefore = await redis.get(`access_token:invalidated:${closedAccess?.sessionId}`);
        await invalidateAccessTokenByUserId(String(openAccess?.userId));
        assert.equal(await redis.get(`access_token:invalidated:${closedAccess?.sessionId}`), closedBefore);
        assert.equal(await validateAccessToken(open.accessToken), null);

        const another = await createUserSession('many@example.com');
        await pauseForInvalidation();
        assert.equal(await revokeSessionByToken(another.refreshToken), true);
        const revokedAccess = await validateRefreshToken(another.refreshToken);
        assert.equal(revokedAccess, null);
        const payload = await jwtVerify(another.refreshToken, getConfig().encodedSecret);
        const session = await (await getDb()).collection('user_secure_sessions').findOne({
            _id: ObjectId.createFromHexString(String(payload.payload.sessionId)),
        });
        assert.equal(session?.isRevoked, true);
    });
});

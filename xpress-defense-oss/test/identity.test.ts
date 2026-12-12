import assert from 'node:assert/strict';
import { decodeJwt } from 'jose';
import { getDb } from '../src/db';
import { getRedisClient } from '../src/redis';
import {
    initiateIdentityVerification,
    verifyIdentity,
} from '../src/identity';
import { normalizeEmail } from '../src/utils';
import { useStateReset } from './reset';

describe('identity', function () {
    useStateReset();

    it('rejects a blank user id and returns a 6-digit OTP with a signed JWT', async function () {
        await assert.rejects(() => initiateIdentityVerification('   '), /Invalid user ID/);

        const issued = await initiateIdentityVerification('person@example.com');
        assert.match(issued.otp, /^\d{6}$/);
        assert.equal(issued.userId, 'person@example.com');

        const payload = decodeJwt(issued.token);
        assert.equal(payload.userId, 'person@example.com');
        assert.equal(typeof payload.jti, 'string');
    });

    it('stores OTP metadata and returns it after a successful verify', async function () {
        const issued = await initiateIdentityVerification('meta@example.com', '10m', undefined, {
            source: 'signup',
        });
        const payload = decodeJwt(issued.token);
        const doc = await (await getDb()).collection('identity_otp_metadata').findOne({ jti: payload.jti });

        assert.deepEqual(doc?.metadata, { source: 'signup' });

        const verified = await verifyIdentity(normalizeEmail('meta@example.com'), issued.otp, issued.token);
        assert.equal(verified.verified, true);
        assert.deepEqual(verified.metadata, { source: 'signup' });
    });

    it('burns a previous token', async function () {
        const burned = await initiateIdentityVerification('burn@example.com');
        await initiateIdentityVerification('burn@example.com', '10m', burned.token);
        const burnedResult = await verifyIdentity(normalizeEmail('burn@example.com'), burned.otp, burned.token);
        assert.equal(burnedResult.success, false);
        assert.equal(burnedResult.message, 'Token usage limit reached. Please request a new OTP.');
    });

    it('reports the attempts left for a wrong OTP', async function () {
        const issued = await initiateIdentityVerification('wrong@example.com');
        const result = await verifyIdentity(normalizeEmail('wrong@example.com'), '000000', issued.token);

        assert.equal(result.verified, false);
        assert.match(result.message || '', /4 attempt\(s\) left/);
    });

    it('blocks a second single-use verification and allows multiuse', async function () {
        const single = await initiateIdentityVerification('single@example.com');
        const first = await verifyIdentity(normalizeEmail('single@example.com'), single.otp, single.token);
        const second = await verifyIdentity(normalizeEmail('single@example.com'), single.otp, single.token);
        assert.equal(first.verified, true);
        assert.equal(second.message, 'Token usage limit reached. Please request a new OTP.');

        const multi = await initiateIdentityVerification('multi@example.com');
        const email = normalizeEmail('multi@example.com');
        assert.equal((await verifyIdentity(email, multi.otp, multi.token, true)).verified, true);
        assert.equal((await verifyIdentity(email, multi.otp, multi.token, true)).verified, true);

        const usage = await getRedisClient();
        const jti = String(decodeJwt(multi.token).jti);
        assert.equal(await usage.get(`email-otp:usage:${jti}`), null);
    });

    it('returns invalid attempt for a bad JWT', async function () {
        const result = await verifyIdentity(normalizeEmail('person@example.com'), '123456', 'not-a-jwt');
        assert.deepEqual(result, {
            success: false,
            verified: false,
            message: 'Invalid attempt',
        });
    });
});

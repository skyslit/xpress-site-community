import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { Expo } from 'expo-server-sdk';
import { getDb } from '../src/db';
import { sendPushNotification } from '../src/expo';
import { createUserIfNotExists } from '../src/session';
import { expoCalls } from './expo-stub';
import { useStateReset } from './reset';

describe('push notifications', function () {
    useStateReset();

    it('allows three general sends and two new-order sends per window', async function () {
        const generalSite = await siteWithToken('general@example.com', 'general-token');
        for (let attempt = 0; attempt < 3; attempt += 1) {
            assert.equal(await sendPushNotification(generalSite, 'general', { title: 'Hi' }), true);
        }
        assert.equal(expoCalls.length, 3);
        assert.equal(await sendPushNotification(generalSite, 'general', { title: 'Hi' }), true);
        assert.equal(expoCalls.length, 3);

        const orderSite = await siteWithToken('orders@example.com', 'order-token');
        assert.equal(await sendPushNotification(orderSite, 'new-order', { title: 'Order' }), true);
        assert.equal(await sendPushNotification(orderSite, 'new-order', { title: 'Order' }), true);
        assert.equal(expoCalls.length, 5);
        assert.equal(await sendPushNotification(orderSite, 'new-order', { title: 'Order' }), true);
        assert.equal(expoCalls.length, 5);
    });

    it('throws when the site or its device tokens are missing', async function () {
        await assert.rejects(
            () => sendPushNotification(new ObjectId().toHexString(), 'general', { title: 'Hi' }),
            /Site not found/,
        );

        const siteId = new ObjectId();
        await (await getDb()).collection('sites').insertOne({ _id: siteId, access: [] });
        await assert.rejects(
            () => sendPushNotification(siteId.toHexString(), 'general', { title: 'Hi' }),
            /No device tokens found/,
        );
    });

    it('sends to device tokens collected from site access', async function () {
        const user = await createUserIfNotExists('push-owner@example.com');
        const siteId = new ObjectId();
        const db = await getDb();
        await db.collection('sites').insertOne({
            _id: siteId,
            access: [{ email: user?.email }],
        });
        await db.collection('device_tokens').insertMany([
            { token: 'token-a', platform: 'ios', userId: String(user?._id) },
            { token: 'token-b', platform: 'android', userId: String(user?._id) },
        ]);

        assert.equal(await sendPushNotification(siteId.toHexString(), 'general', { title: 'Hi' }), true);
        const message = expoCalls[0]?.[0] as { to?: string[] };
        assert.deepEqual([...(message.to || [])].sort(), ['token-a', 'token-b']);
    });

    it('returns true when a chunk send fails', async function () {
        const siteId = await siteWithToken('chunk@example.com', 'chunk-token');
        (Expo.prototype as any).sendPushNotificationsAsync = async () => {
            throw new Error('expo down');
        };

        assert.equal(await sendPushNotification(siteId, 'general', { title: 'Hi' }), true);
    });
});

async function siteWithToken(email: string, token: string) {
    const user = await createUserIfNotExists(email);
    const siteId = new ObjectId();
    const db = await getDb();
    await db.collection('sites').insertOne({
        _id: siteId,
        access: [{ email: user?.email }],
    });
    await db.collection('device_tokens').insertOne({
        token,
        platform: 'ios',
        userId: String(user?._id),
    });
    return siteId.toHexString();
}

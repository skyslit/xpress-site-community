import assert from 'node:assert/strict';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import { ObjectId } from 'mongodb';
import { getDb } from '../src/db';
import { sendNotification } from '../src/notifications';
import { createUserIfNotExists } from '../src/session';
import { expoCalls } from './expo-stub';
import { sesMock } from './ses-mock';
import { useStateReset } from './reset';

describe('notifications', function () {
    useStateReset();

    it('requires a site id and fills default card, launch page, and payload', async function () {
        await assert.rejects(() => sendNotification({
            siteId: '',
            title: 'Hello',
            message: 'There',
            action: 'open',
        }), /Site ID is required/);

        const siteId = await siteWithToken('defaults@example.com', 'default-token');
        const saved = await sendNotification({
            siteId,
            title: 'Hello',
            message: 'There',
            action: 'open',
            channels: [],
        });

        assert.equal(saved.cardType, 'default');
        assert.equal(saved.launchPage, 'notification');
        assert.equal(saved.payload.type, 'notification');
        assert.equal(saved.payload.siteId, siteId);
        assert.equal(saved.expiryAt, null);
        const stored = await (await getDb()).collection('notifications').findOne({ siteId });
        assert.equal(stored?.cardType, 'default');
    });

    it('inserts without a key and upserts with a key', async function () {
        const siteId = new ObjectId().toHexString();
        await sendNotification({
            siteId,
            title: 'One',
            message: 'First',
            action: 'open',
            channels: [],
        });
        await sendNotification({
            siteId,
            title: 'Two',
            message: 'Second',
            action: 'open',
            channels: [],
        });
        assert.equal(await (await getDb()).collection('notifications').countDocuments({ siteId }), 2);

        const keyedSite = new ObjectId().toHexString();
        await sendNotification({
            siteId: keyedSite,
            title: 'Draft',
            message: 'First',
            action: 'open',
            notificationKey: 'welcome',
            channels: [],
        });
        await sendNotification({
            siteId: keyedSite,
            title: 'Final',
            message: 'Second',
            action: 'open',
            notificationKey: 'welcome',
            channels: [],
        });
        const docs = await (await getDb()).collection('notifications').find({ siteId: keyedSite }).toArray();
        assert.equal(docs.length, 1);
        assert.equal(docs[0]?.title, 'Final');
    });

    it('returns an existing notification without pushing when skipIfAlreadySent is set', async function () {
        const siteId = new ObjectId().toHexString();
        const existingId = new ObjectId();
        await (await getDb()).collection('notifications').insertOne({
            _id: existingId,
            siteId,
            notificationKey: 'welcome',
            title: 'Existing',
        });

        const result = await sendNotification({
            siteId,
            title: 'New',
            message: 'Nope',
            action: 'open',
            notificationKey: 'welcome',
            skipIfAlreadySent: true,
        });
        assert.equal(String(result._id), existingId.toHexString());
        assert.equal(expoCalls.length, 0);
    });

    it('picks the push channel from the sound and sends email on the email channel', async function () {
        const silentSite = await siteWithToken('silent@example.com', 'silent-token');
        const generalSite = await siteWithToken('general-sound@example.com', 'general-token');
        const customSite = await siteWithToken('custom@example.com', 'custom-token');

        await sendNotification({
            siteId: silentSite,
            title: 'Silent',
            message: 'Body',
            action: 'open',
            channels: ['push'],
        });
        await sendNotification({
            siteId: generalSite,
            title: 'General',
            message: 'Body',
            action: 'open',
            sound: 'default',
            channels: ['push'],
        });
        await sendNotification({
            siteId: customSite,
            title: 'Custom',
            message: 'Body',
            action: 'open',
            sound: 'shopify_sale_sound.mp3',
            channels: ['push'],
        });

        assert.equal(channelId(0), 'silent-notification-channel');
        assert.equal(channelId(1), 'general-notification-channel');
        assert.equal(channelId(2), 'custom-sound-channel');

        const emailSite = new ObjectId().toHexString();
        await sendNotification({
            siteId: emailSite,
            title: 'Mail',
            message: 'Body',
            action: 'open',
            channels: ['email'],
            emailPayload: {
                to: ['reader@example.com'],
                subject: 'Mail',
                body: { html: '<p>Mail</p>' },
                purpose: 'notification-mail',
            },
        });
        const input = sesMock.commandCalls(SendEmailCommand).at(-1)?.args[0].input;
        assert.deepEqual(input?.Destination?.ToAddresses, ['reader@example.com']);
        assert.equal(input?.Content?.Simple?.Subject?.Data, 'Mail');
    });

    it('does not throw when the push send fails', async function () {
        const siteId = new ObjectId();
        await (await getDb()).collection('sites').insertOne({ _id: siteId, access: [] });

        const result = await sendNotification({
            siteId: siteId.toHexString(),
            title: 'Failed',
            message: 'Body',
            action: 'open',
            channels: ['push'],
        });
        assert.equal(result.title, 'Failed');
    });
});

function channelId(index: number) {
    return (expoCalls[index]?.[0] as { channelId?: string } | undefined)?.channelId;
}

async function siteWithToken(email: string, token: string) {
    const user = await createUserIfNotExists(email);
    const siteId = new ObjectId();
    await (await getDb()).collection('sites').insertOne({
        _id: siteId,
        access: [{ email: user?.email }],
    });
    await (await getDb()).collection('device_tokens').insertOne({
        token,
        platform: 'ios',
        userId: String(user?._id),
    });
    return siteId.toHexString();
}

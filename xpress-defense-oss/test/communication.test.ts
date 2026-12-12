import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import { ObjectId } from 'mongodb';
import blacklistedEmailDomains from '../data/blacklisted-email-domains.json';
import { renderTemplate, renderTemplateFile, sendEmail } from '../src/communication';
import { getDb } from '../src/db';
import { sesMock } from './ses-mock';
import { useStateReset } from './reset';

const blacklist = blacklistedEmailDomains as string[];

describe('communication', function () {
    useStateReset();

    it('renders an EJS string and caches a template file', async function () {
        assert.equal(await renderTemplate('Hello <%= name %>', { name: 'Ada' }), 'Hello Ada');

        const file = path.join(os.tmpdir(), `xpress-defense-${crypto.randomUUID()}.ejs`);
        await fs.promises.writeFile(file, 'Hello <%= name %>');
        assert.equal(await renderTemplateFile(file, { name: 'Ada' }), 'Hello Ada');
        await fs.promises.writeFile(file, 'Changed <%= name %>');
        assert.equal(await renderTemplateFile(file, { name: 'Ada' }), 'Hello Ada');
        await fs.promises.unlink(file);
    });

    it('drops invalid and duplicate addresses and blocks disposable and blacklisted domains', async function () {
        blacklist.push('blocked.test');
        try {
            const result = await sendEmail({
                to: ['nope', 'A@Example.com', 'a@example.com', 'person@guerrillamail.com', 'user@blocked.test'],
                subject: 'Hello',
                body: { html: '<p>Hello</p>' },
                purpose: 'cleanup',
            });

            assert.deepEqual(result.approvedToAddresses, ['A@Example.com']);
            assert.deepEqual(result.blockedToAddresses.map((entry) => entry.address).sort(), [
                'person@guerrillamail.com',
                'user@blocked.test',
            ]);
            assert.equal(result.success, false);
            const input = sentEmails()[0]?.args[0].input;
            assert.deepEqual(input?.Destination?.ToAddresses, ['A@Example.com']);
        } finally {
            blacklist.pop();
        }
    });

    it('blocks the eighth send for an address and purpose', async function () {
        const message = {
            to: ['rate@example.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
            purpose: 'rate-check',
        };

        for (let attempt = 0; attempt < 7; attempt += 1) {
            const result = await sendEmail(message);
            assert.equal(result.success, true);
        }

        const blocked = await sendEmail(message);
        assert.equal(blocked.success, false);
        assert.match(blocked.blockedToAddresses[0]?.reason || '', /Maximum email send rate/);
        assert.equal(sentEmails().length, 7);
    });

    it('does not call SES when nothing is approved', async function () {
        const invalid = await sendEmail({
            to: ['not-an-email'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
        });
        assert.equal(invalid.success, false);
        assert.match(invalid.message || '', /No valid email addresses/);
        assert.equal(sentEmails().length, 0);
    });

    it('sends through SES and keeps success false when another address was blocked', async function () {
        const result = await sendEmail({
            from: 'news@example.com',
            to: ['reader@example.com', 'drop@guerrillamail.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>', text: 'Hello' },
            purpose: 'mixed',
        });

        assert.equal(result.success, false);
        assert.equal(result.messageId, 'test-message-id');
        const input = sentEmails()[0]?.args[0].input;
        assert.equal(input?.FromEmailAddress, 'news@example.com');
        assert.equal(input?.Content?.Simple?.Subject?.Data, 'Hello');
        assert.equal(input?.Content?.Simple?.Body?.Html?.Data, '<p>Hello</p>');
        assert.deepEqual(input?.Destination?.ToAddresses, ['reader@example.com']);
    });

    it('requires a site owner when reply-to is enforced', async function () {
        await assert.rejects(() => sendEmail({
            to: ['reader@example.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
            enforceReplyTo: true,
            purpose: 'reply',
        }), /siteId is not provided/);

        await assert.rejects(() => sendEmail({
            to: ['reader@example.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
            enforceReplyTo: true,
            siteId: new ObjectId().toHexString(),
            purpose: 'reply-missing-site',
        }), /Site not found/);

        const db = await getDb();
        const siteWithoutOwner = new ObjectId();
        await db.collection('sites').insertOne({ _id: siteWithoutOwner });
        await assert.rejects(() => sendEmail({
            to: ['reader@example.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
            enforceReplyTo: true,
            siteId: siteWithoutOwner.toHexString(),
            purpose: 'reply-no-owner',
        }), /Site owner not found/);

        const missingUserSite = new ObjectId();
        await db.collection('sites').insertOne({
            _id: missingUserSite,
            createdBy: new ObjectId().toHexString(),
        });
        await assert.rejects(() => sendEmail({
            to: ['reader@example.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
            enforceReplyTo: true,
            siteId: missingUserSite.toHexString(),
            purpose: 'reply-missing-user',
        }), /Site owner not found/);

        const userWithoutEmail = new ObjectId();
        const siteWithoutEmail = new ObjectId();
        await db.collection('users').insertOne({ _id: userWithoutEmail });
        await db.collection('sites').insertOne({
            _id: siteWithoutEmail,
            createdBy: userWithoutEmail.toHexString(),
        });
        await assert.rejects(() => sendEmail({
            to: ['reader@example.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
            enforceReplyTo: true,
            siteId: siteWithoutEmail.toHexString(),
            purpose: 'reply-no-email',
        }), /Reply to address not found/);

        const ownerId = new ObjectId();
        const siteId = new ObjectId();
        await db.collection('users').insertOne({ _id: ownerId, email: 'owner@example.com' });
        await db.collection('sites').insertOne({
            _id: siteId,
            createdBy: ownerId.toHexString(),
        });
        const sent = await sendEmail({
            to: ['reader@example.com'],
            subject: 'Hello',
            body: { html: '<p>Hello</p>' },
            enforceReplyTo: true,
            siteId: siteId.toHexString(),
            purpose: 'reply-ok',
        });
        assert.equal(sent.success, true);
        assert.deepEqual(sentEmails().at(-1)?.args[0].input.ReplyToAddresses, ['owner@example.com']);
    });
});

function sentEmails() {
    return sesMock.commandCalls(SendEmailCommand);
}

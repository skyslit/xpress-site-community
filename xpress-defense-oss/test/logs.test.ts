import assert from 'node:assert/strict';
import { xpressLogs } from '../src/logs';
import { consoleErrorCalls } from './console-capture';
import { fetchCalls, setFetchHandler } from './fetch-stub';
import { useStateReset } from './reset';

describe('logs', function () {
    useStateReset();

    afterEach(function () {
        delete process.env.XPRESS_LOGGER_URL;
        delete process.env.XPRESS_LOG_PROJECT;
    });

    it('warns once when the project name is missing and does not post', function () {
        process.env.XPRESS_LOGGER_URL = 'http://logs.test';
        delete process.env.XPRESS_LOG_PROJECT;
        const before = consoleErrorCalls.length;

        xpressLogs.log({ message: 'one' });
        xpressLogs.log({ message: 'two' });

        const warnings = consoleErrorCalls.slice(before).filter((args) => args[0] === 'xpressLogs requires XPRESS_LOG_PROJECT');
        assert.equal(warnings.length, 1);
        assert.equal(logPosts().length, 0);
    });

    it('does not post when the logger url is missing', async function () {
        delete process.env.XPRESS_LOGGER_URL;
        xpressLogs.log({ message: 'silent' });
        await xpressLogs.flush();
        assert.equal(logPosts().length, 0);
    });

    it('copies context, truncates messages, and drops data that is not an object', async function () {
        enableLogger();
        xpressLogs.setContext({ siteId: 'site-1', userId: 'user-1' });
        xpressLogs.requestMiddleware({}, {}, () => {
            xpressLogs.log({ message: 'inside' });
        });
        xpressLogs.log({ message: 'outside' });
        xpressLogs.log({
            message: 'm'.repeat(9000),
            data: ['nope'] as any,
            siteId: 's'.repeat(200),
            userId: 'u'.repeat(200),
        });
        xpressLogs.log({
            message: 'big',
            data: { blob: 'x'.repeat(33 * 1024) },
        });

        await xpressLogs.flush();
        const logs = postedLogs();
        assert.equal(logs[0]?.message, 'inside');
        assert.equal(logs[0]?.siteId, null);
        assert.equal(logs[0]?.userId, null);
        assert.equal(logs[1]?.message, 'outside');
        assert.equal(logs[1]?.siteId, 'site-1');
        assert.equal(logs[1]?.userId, 'user-1');
        assert.equal(logs[2]?.message.length, 8000);
        assert.equal(logs[2]?.data, null);
        assert.equal(logs[2]?.siteId?.length, 128);
        assert.equal(logs[2]?.userId?.length, 128);
        assert.deepEqual(logs[3]?.data, { truncated: true });

        const post = logPosts()[0];
        const headers = post?.init?.headers as Record<string, string>;
        assert.equal(post?.url, 'http://logs.test/v1/logs');
        assert.equal(headers['x-internal-secret-key'], process.env.INTERNAL_SECRET_KEY);
    });

    it('keeps the batch when the post fails and does not throw', async function () {
        enableLogger();
        setFetchHandler(async () => new Response('no', { status: 500 }));
        xpressLogs.log({ message: 'retry-me' });

        await assert.doesNotReject(() => xpressLogs.flush());
        assert.equal(logPosts().length, 1);

        setFetchHandler(async () => new Response('{}', { status: 200 }));
        fetchCalls.length = 0;
        await xpressLogs.flush();
        assert.equal(postedLogs()[0]?.message, 'retry-me');
    });
});

function enableLogger() {
    process.env.XPRESS_LOGGER_URL = 'http://logs.test';
    process.env.XPRESS_LOG_PROJECT = 'defense';
}

function logPosts() {
    return fetchCalls.filter((call) => call.url.includes('/v1/logs'));
}

function postedLogs() {
    const body = JSON.parse(String(logPosts()[0]?.init?.body));
    return body.logs as Array<{
        message: string;
        siteId: string | null;
        userId: string | null;
        data: Record<string, unknown> | null;
    }>;
}

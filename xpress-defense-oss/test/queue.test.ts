import assert from 'node:assert/strict';
import amqplib from 'amqplib';
import { ObjectId } from 'mongodb';
import { getDb } from '../src/db';
import {
    Queue,
    QueueItem,
    createJob,
    getAllQueues,
    getQueueByName,
    pushToQueue,
} from '../src/queue';
import { fetchCalls } from './fetch-stub';
import { waitFor } from './helpers';
import { useStateReset } from './reset';

const closers: Array<() => Promise<void>> = [];

describe('queue', function () {
    useStateReset();

    afterEach(async function () {
        while (closers.length > 0) {
            const close = closers.pop();
            if (close) {
                await close().catch(() => undefined);
            }
        }
    });

    it('registers queues and writes a pending job', async function () {
        const name = `registered-${crypto.randomUUID()}`;
        const queue = new Queue(name);
        assert.equal(getQueueByName(name), queue);
        assert.equal(getQueueByName(`missing-${crypto.randomUUID()}`), null);
        assert.ok(getAllQueues().includes(queue));

        const job = await createJob('site-1', name, '{"a":1}', 3);
        assert.ok(job);
        assert.equal(job?.siteId, 'site-1');
        assert.equal(job?.queueName, name);
        assert.equal(job?.payload, '{"a":1}');
        assert.equal(job?.maxRetry, 3);
        assert.equal(job?.progress, 0);
        assert.equal(job?.progressLabel, '');
        assert.equal(job?.err, null);
        assert.equal(job?.finalStatus, 'pending');
        assert.equal(job?.attempt, 0);
        assert.ok(job?.createdAt instanceof Date);
    });

    it('clamps progress, records attempts, and posts the latest progress', async function () {
        const created = await createJob('site-1', 'progress', '{}', 2);
        const item = makeItem(created);
        await item.updateProgress(40, 'early');
        await item.updateProgress(150.239, 'done');
        await item.cleanup();

        const stored = await (await getDb()).collection('jobs').findOne({ _id: created?._id });
        assert.equal(stored?.progress, 100);
        assert.equal(stored?.progressLabel, 'done');

        const post = fetchCalls.find((call) => call.url === 'http://socket.test/api/v1/events/emit');
        const body = JSON.parse(String(post?.init?.body));
        assert.equal(body.room, `job-update/${created?._id}`);
        assert.equal(body.data.progress, 100);
        assert.equal(body.data.progressLabel, 'done');

        const completed = makeItem(await createJob('site-1', 'completed', '{}', 1));
        await completed.markItemAsCompleted();
        assert.equal((await (await getDb()).collection('jobs').findOne({ _id: completed.content._id }))?.finalStatus, 'completed');

        const failed = makeItem(await createJob('site-1', 'failed', '{}', 1));
        await failed.markItemAsFailed();
        assert.equal((await (await getDb()).collection('jobs').findOne({ _id: failed.content._id }))?.finalStatus, 'failed');

        const attempts = makeItem(await createJob('site-1', 'attempts', '{}', 3));
        attempts.content.attempt = Number.NaN;
        await attempts.recordAttempt();
        await attempts.recordAttempt();
        assert.equal(attempts.content.attempt, 2);
        assert.equal((await (await getDb()).collection('jobs').findOne({ _id: attempts.content._id }))?.attempt, 2);

        assert.equal(await attempts.recordActivity('saved', 'warn'), true);
        const logged = await (await getDb()).collection('jobs').findOne({ _id: attempts.content._id });
        assert.equal(logged?.log?.at(-1)?.message, 'saved');
        assert.equal(logged?.log?.at(-1)?.type, 'warn');

        const retryable = makeItem(created);
        retryable.content.attempt = 1;
        retryable.content.maxRetry = 2;
        assert.equal(retryable.canRetry(), true);
        retryable.content.attempt = 2;
        assert.equal(retryable.canRetry(), false);
        retryable.content.maxRetry = undefined;
        retryable.content.attempt = 0;
        assert.equal(retryable.canRetry(), false);
    });

    it('acks a missing job, completes a successful item, retries, and stores invalid JSON', async function () {
        const missingQueue = await listenQueue(async () => undefined);
        const missingId = new ObjectId().toHexString();
        assert.equal(await pushToQueue(missingQueue.name, { _id: missingId }), true);
        await waitFor(async () => (await queueDepth(missingQueue.channel, missingQueue.name)) === 0);
        await new Promise((resolve) => setTimeout(resolve, 200));
        assert.equal(await (await getDb()).collection('errored_jobs').countDocuments(), 0);
        assert.equal(await queueDepth(missingQueue.channel, missingQueue.name), 0);

        let handled = 0;
        const successQueue = await listenQueue(async () => {
            handled += 1;
        });
        const successJob = await createJob('site-1', successQueue.name, '{}', 1);
        assert.equal(await pushToQueue(successQueue.name, { _id: String(successJob?._id) }), true);
        await waitFor(async () => {
            const job = await (await getDb()).collection('jobs').findOne({ _id: successJob?._id });
            return job?.finalStatus === 'completed' && job?.progress === 100;
        });
        assert.equal(handled, 1);

        let failures = 0;
        const retryQueue = await listenQueue(async () => {
            failures += 1;
            throw new Error('try again');
        });
        const retryJob = await createJob('site-1', retryQueue.name, '{}', 2);
        assert.equal(await pushToQueue(retryQueue.name, { _id: String(retryJob?._id) }), true);
        await waitFor(async () => {
            const job = await (await getDb()).collection('jobs').findOne({ _id: retryJob?._id });
            return job?.attempt === 2 && job?.finalStatus === 'failed';
        });
        await new Promise((resolve) => setTimeout(resolve, 300));
        const retried = await (await getDb()).collection('jobs').findOne({ _id: retryJob?._id });
        assert.equal(retried?.attempt, 2);
        assert.equal(failures, 2);

        const invalidQueue = await listenQueue(async () => undefined);
        invalidQueue.channel.sendToQueue(invalidQueue.name, Buffer.from('not-json'));
        await waitFor(async () => (await (await getDb()).collection('errored_jobs').countDocuments({ payload: 'not-json' })) === 1);
    });
});

function makeItem(job: { _id?: unknown } | null) {
    const queue = new Queue(`item-${crypto.randomUUID()}`);
    return new QueueItem({
        _id: job?._id,
        attempt: 0,
        maxRetry: 0,
        queueName: queue.name,
    }, {} as any, {}, queue);
}

class HandlingQueue extends Queue {
    constructor(name: string, private handler: (item: QueueItem) => Promise<void>) {
        super(name);
    }

    override async onItem(item: QueueItem) {
        await this.handler(item);
    }
}

async function listenQueue(handler: (item: QueueItem) => Promise<void>) {
    const endpoint = process.env.RABBIT_MQ_ENDPOINT;
    if (!endpoint) {
        throw new Error('RABBIT_MQ_ENDPOINT is not set');
    }
    const connection = await amqplib.connect(endpoint);
    const channel = await connection.createChannel();
    const queue = new HandlingQueue(`listen-${crypto.randomUUID()}`, handler);
    await queue.listen(channel);
    closers.push(async () => {
        await channel.close();
        await connection.close();
    });
    return { name: queue.name, channel };
}

async function queueDepth(channel: amqplib.Channel, name: string) {
    const info = await channel.checkQueue(name);
    return info.messageCount;
}

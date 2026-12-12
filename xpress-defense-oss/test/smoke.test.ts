import assert from 'node:assert/strict';
import amqplib from 'amqplib';
import { getDb } from '../src/db';
import { getRedisClient, getTokenUsage } from '../src/redis';
import { createJob, pushToQueue } from '../src/queue';
import { useStateReset } from './reset';

describe('defense backends', function () {
    useStateReset();

    it('writes and reads a Mongo document', async function () {
        const db = await getDb();
        const inserted = await db.collection('smoke').insertOne({ name: 'alpha' });
        const found = await db.collection('smoke').findOne({ _id: inserted.insertedId });

        assert.equal(found?.name, 'alpha');
    });

    it('increments token usage and sets a ttl', async function () {
        const first = await getTokenUsage('smoke-token', 30);
        const second = await getTokenUsage('smoke-token', 30);

        assert.equal(first, 1);
        assert.equal(second, 2);

        const redis = await getRedisClient();
        const ttl = Number(await redis.ttl('email-otp:usage:smoke-token'));
        assert.ok(ttl > 0 && ttl <= 31);
    });

    it('creates a job and pushes it to RabbitMQ', async function () {
        const queueName = `smoke-${crypto.randomUUID()}`;
        const job = await createJob('site-smoke', queueName, JSON.stringify({ hello: 'world' }), 1);

        assert.ok(job?._id);

        const payload = { _id: String(job._id), queueName };
        const sent = await pushToQueue(queueName, payload);
        assert.equal(sent, true);

        const stored = await (await getDb()).collection('jobs').findOne({ _id: job._id });
        assert.equal(stored?.queueName, queueName);

        const body = await takeQueueMessage(queueName);
        assert.deepEqual(JSON.parse(body), payload);
    });
});

async function takeQueueMessage(queueName: string): Promise<string> {
    const endpoint = process.env.RABBIT_MQ_ENDPOINT;
    if (!endpoint) {
        throw new Error('RABBIT_MQ_ENDPOINT is not set');
    }

    const connection = await amqplib.connect(endpoint);
    try {
        const channel = await connection.createChannel();
        const body = await new Promise<string>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error(`No message on ${queueName}`)), 10_000);
            channel.consume(queueName, (msg) => {
                if (!msg) {
                    return;
                }
                clearTimeout(timer);
                channel.ack(msg);
                resolve(msg.content.toString());
            });
        });
        await channel.close();
        return body;
    } finally {
        await connection.close();
    }
}

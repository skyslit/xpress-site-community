import { MongoMemoryServer } from 'mongodb-memory-server';
import { RedisMemoryServer } from 'redis-memory-server';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import { closeDb } from '../src/db';
import { closeRedis } from '../src/redis';
import { closeRabbitMQConnection } from '../src/queue';
import './console-capture';
import './ses-mock';
import { installExpoStub } from './expo-stub';
import { installFetchStub } from './fetch-stub';

// Read by modules when the test file is imported, which happens before mochaGlobalSetup.
process.env.INTERNAL_SECRET_KEY = 'test-internal-secret';
process.env.AWS_ACCESS_KEY_ID = 'test-access-key';
process.env.AWS_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.AWS_REGION = 'ap-south-1';
process.env.SOCKET_SERVER_ENDPOINT = 'http://socket.test';

installExpoStub();

const RABBIT_USER = 'xpress';
const RABBIT_PASS = 'xpress';

let mongo: MongoMemoryServer | undefined;
let redis: RedisMemoryServer | undefined;
let rabbit: StartedRabbitMQContainer | undefined;

export async function mochaGlobalSetup() {
    try {
        await Promise.all([
            (async () => {
                mongo = await MongoMemoryServer.create();
                process.env.MONGO_URI = mongo.getUri();
            })(),
            (async () => {
                redis = await RedisMemoryServer.create();
                const host = await redis.getHost();
                const port = await redis.getPort();
                process.env.REDIS_URL = `redis://${host}:${port}`;
            })(),
            (async () => {
                // guest is loopback-only inside the image, so the suite uses its own user.
                rabbit = await new RabbitMQContainer('rabbitmq:3-alpine')
                    .withEnvironment({
                        RABBITMQ_DEFAULT_USER: RABBIT_USER,
                        RABBITMQ_DEFAULT_PASS: RABBIT_PASS,
                    })
                    .withStartupTimeout(60_000)
                    .start();

                const amqpUrl = new URL(rabbit.getAmqpUrl());
                amqpUrl.username = RABBIT_USER;
                amqpUrl.password = RABBIT_PASS;
                process.env.RABBIT_MQ_ENDPOINT = amqpUrl.toString();
            })(),
        ]);

        process.env.JWT_SECRET = 'test-jwt-secret';
        installFetchStub();
    } catch (error) {
        await stopServers();
        throw error;
    }
}

export async function mochaGlobalTeardown() {
    await stopServers();
}

async function stopServers() {
    await Promise.allSettled([
        closeRabbitMQConnection(),
        closeRedis(),
        closeDb(),
    ]);

    const currentRabbit = rabbit;
    const currentRedis = redis;
    const currentMongo = mongo;
    rabbit = undefined;
    redis = undefined;
    mongo = undefined;

    await Promise.allSettled([
        currentRabbit?.stop(),
        currentRedis?.stop(),
        currentMongo?.stop(),
    ]);
}

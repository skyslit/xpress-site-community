import { createClient } from "redis";

let __redisClient: ReturnType<typeof createClient> = null;

export async function getRedisClient(): Promise<ReturnType<typeof createClient>> {
    if (__redisClient && __redisClient?.isOpen === true) {
        return __redisClient;
    }

    if (!process.env.REDIS_URL) {
        throw new Error('REDIS_URL is not set');
    }

    __redisClient = createClient({
        url: process.env.REDIS_URL
    });
    
    __redisClient.on('error', (err) => console.error('Redis Client Error', err));

    await __redisClient.connect();

    return __redisClient;
}

export async function closeRedis() {
    if (!__redisClient) {
        return;
    }

    const current = __redisClient;
    __redisClient = null;

    if (current.isOpen) {
        await current.quit();
    }
}

function getUsageKey(tokenIdentifier: string) {
    return `email-otp:usage:${tokenIdentifier}`;
}

export async function getTokenUsage(tokenIdentifier: string, expiryInSeconds: number) {
    const redisClient = await getRedisClient();

    const usageKey = getUsageKey(tokenIdentifier);
    const usageCount = await redisClient.incr(usageKey);

    if (usageCount === 1) {
        // first use, set expiry
        await redisClient.expire(usageKey, expiryInSeconds + 1);
    }

    return Number(usageCount);
}

export async function setTokenUsage(tokenIdentifier: string, usageCount: number, expiryInSeconds: number) {
    const redisClient = await getRedisClient();

    const usageKey = getUsageKey(tokenIdentifier);
    await redisClient.set(usageKey, usageCount, { expiration: { type: 'EX', value: expiryInSeconds + 1 } });
}
import { createClient } from "redis";
import { logCaught } from "./story-log";

let client: ReturnType<typeof createClient>;

async function connectToRedis() {
    if (client) return client;

    const url = process.env.REDIS_URL;

    if (!url) throw new Error('REDIS_URL is not set');

    client = await createClient({
        url,
    })
        .on("error", (err) => logCaught('Redis connection failed', err))
        .connect();

    return client;
}

export async function getTestKey() {
    const client = await connectToRedis();
    const r = await client.get('test');
    return r;
}

export function getCacheKey(siteId: string, pageSlug: string) {
    return `s/${siteId}/p/${pageSlug}`;
}

export async function deleteCacheKey(key: string) {
    try {
        const client = await connectToRedis();
        await client.del(key);
    } catch (e) {
        logCaught('Cache delete failed', e, { key });
    }
}

export async function setCache(key: string, value: any, ttlInSeconds: number) {
    try {
        const client = await connectToRedis();
        await client.set(key, JSON.stringify(value), { EX: ttlInSeconds });
    } catch (e) {
        logCaught('Cache write failed', e, { key });
    }

    return value;
}

export async function getCache(key: string) {
    try {
        const client = await connectToRedis();
        const value = await client.get(key);
        return value ? JSON.parse(value as string) : null;
    } catch (e) {
        logCaught('Cache read failed', e, { key });
    }

    return null;
}

export const TEMPLATE_FILE_CACHE_TTL_SECONDS = 10 * 60;

export function templateFileCacheKey(slug: string, branch: string, relativePath: string): string {
    return `template-file:${slug}:${branch}:${relativePath}`;
}

export function templateFileIndexKey(slug: string, branch: string): string {
    return `template-file-index:${slug}:${branch}`;
}

/** `null` is a miss. `undefined` means Redis could not be read. */
export async function readRawCache(key: string): Promise<string | null | undefined> {
    try {
        const client = await connectToRedis();
        const value = await client.get(key);
        if (value == null) {
            return null;
        }
        return typeof value === 'string' ? value : value.toString();
    } catch (e) {
        logCaught('Template cache read failed', e, { key });
        return undefined;
    }
}

export async function rememberTemplateFile(
    slug: string,
    branch: string,
    relativePath: string,
    content: string,
): Promise<void> {
    try {
        const client = await connectToRedis();
        await client.set(templateFileCacheKey(slug, branch, relativePath), content, {
            EX: TEMPLATE_FILE_CACHE_TTL_SECONDS,
        });
        await client.sAdd(templateFileIndexKey(slug, branch), relativePath);
    } catch (e) {
        logCaught('Template cache write failed', e, { slug, branch, relativePath });
    }
}
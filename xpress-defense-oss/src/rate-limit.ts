import { RateLimiterMemory, RateLimiterRedis, RateLimiterRes, type RateLimiterAbstract } from 'rate-limiter-flexible';
import { getRedisClient } from './redis';
import type { ApiKeyPayload } from './api-keys';

/**
 * Rate limits for requests authorised by a site API key. Counters live in Redis so every API
 * server instance shares them; if Redis is unreachable each instance falls back to its own
 * in-memory counters rather than rejecting traffic.
 *
 * Two limits apply to every request, both per one-minute window:
 * - per key  (API_RATE_LIMIT_PER_KEY,  default 120): fairness between a site's integrations
 * - per site (API_RATE_LIMIT_PER_SITE, default 300): stops a site multiplying its quota with more keys
 */

const WINDOW_SECONDS = 60;
const DEFAULT_PER_KEY = 120;
const DEFAULT_PER_SITE = 300;

export type RateLimitInfo = {
    /** Requests allowed in the window by the limit that is closest to running out. */
    limit: number;
    remaining: number;
    /** Seconds until that limit's window resets. */
    resetSeconds: number;
};

export type RateLimitDecision =
    | { allowed: true; info: RateLimitInfo }
    | { allowed: false; info: RateLimitInfo; retryAfterSeconds: number };

function readLimit(name: string, fallback: number): number {
    const value = Number(process.env[name]);
    return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function getApiRateLimits() {
    return {
        perKey: readLimit('API_RATE_LIMIT_PER_KEY', DEFAULT_PER_KEY),
        perSite: readLimit('API_RATE_LIMIT_PER_SITE', DEFAULT_PER_SITE),
        windowSeconds: WINDOW_SECONDS,
    };
}

type Limiter = { limiter: RateLimiterAbstract; points: number };
type LimiterPair = { key: Limiter; site: Limiter };

let memoryLimiters: LimiterPair | null = null;
let redisLimiters: { client: unknown; pair: LimiterPair } | null = null;

function memoryPair(): LimiterPair {
    if (!memoryLimiters) {
        const { perKey, perSite } = getApiRateLimits();
        memoryLimiters = {
            key: { points: perKey, limiter: new RateLimiterMemory({ keyPrefix: 'api_rl_key', points: perKey, duration: WINDOW_SECONDS }) },
            site: { points: perSite, limiter: new RateLimiterMemory({ keyPrefix: 'api_rl_site', points: perSite, duration: WINDOW_SECONDS }) },
        };
    }
    return memoryLimiters;
}

async function currentPair(): Promise<LimiterPair> {
    let client: Awaited<ReturnType<typeof getRedisClient>>;
    try {
        client = await getRedisClient();
    } catch (error) {
        console.error('Rate limiting falls back to memory: Redis unavailable', error);
        return memoryPair();
    }

    // getRedisClient() replaces its client after a disconnect; rebuild limiters to match.
    if (!redisLimiters || redisLimiters.client !== client) {
        const { perKey, perSite } = getApiRateLimits();
        const fallback = memoryPair();
        const build = (keyPrefix: string, points: number, insurance: RateLimiterAbstract) => new RateLimiterRedis({
            storeClient: client,
            useRedisPackage: true,
            keyPrefix,
            points,
            duration: WINDOW_SECONDS,
            rejectIfRedisNotReady: true,
            insuranceLimiter: insurance,
        });
        redisLimiters = {
            client,
            pair: {
                key: { points: perKey, limiter: build('api_rl_key', perKey, fallback.key.limiter) },
                site: { points: perSite, limiter: build('api_rl_site', perSite, fallback.site.limiter) },
            },
        };
    }
    return redisLimiters.pair;
}

const toSeconds = (ms: number) => Math.max(1, Math.ceil(ms / 1000));

function info(points: number, res: RateLimiterRes): RateLimitInfo {
    return { limit: points, remaining: Math.max(0, res.remainingPoints), resetSeconds: toSeconds(res.msBeforeNext) };
}

async function consume(limiter: Limiter, key: string): Promise<{ ok: boolean; info: RateLimitInfo }> {
    try {
        return { ok: true, info: info(limiter.points, await limiter.limiter.consume(key)) };
    } catch (rejection) {
        if (rejection instanceof RateLimiterRes) {
            return { ok: false, info: info(limiter.points, rejection) };
        }
        throw rejection;
    }
}

/** Counts one request against the key's and the site's limits. */
export async function consumeApiKeyRateLimit(payload: Pick<ApiKeyPayload, 'keyId' | 'siteId'>): Promise<RateLimitDecision> {
    try {
        const pair = await currentPair();

        const perKey = await consume(pair.key, payload.keyId);
        if (!perKey.ok) {
            return { allowed: false, info: perKey.info, retryAfterSeconds: perKey.info.resetSeconds };
        }

        const perSite = await consume(pair.site, payload.siteId);
        if (!perSite.ok) {
            return { allowed: false, info: perSite.info, retryAfterSeconds: perSite.info.resetSeconds };
        }

        // Report whichever limit the caller will hit first.
        return { allowed: true, info: perSite.info.remaining < perKey.info.remaining ? perSite.info : perKey.info };
    } catch (error) {
        // Never turn a limiter fault into an outage: let the request through.
        console.error('Rate limiter failed; allowing request', error);
        const { perKey } = getApiRateLimits();
        return { allowed: true, info: { limit: perKey, remaining: perKey, resetSeconds: WINDOW_SECONDS } };
    }
}

/** Sets RateLimit-* (and Retry-After when limited) on an Express-style response. */
export function applyRateLimitHeaders(
    res: { setHeader?(name: string, value: string): unknown },
    result: { rateLimit?: RateLimitInfo | null; retryAfterSeconds?: number },
) {
    if (typeof res?.setHeader !== 'function') {
        return;
    }
    if (result.rateLimit) {
        res.setHeader('RateLimit-Limit', String(result.rateLimit.limit));
        res.setHeader('RateLimit-Remaining', String(result.rateLimit.remaining));
        res.setHeader('RateLimit-Reset', String(result.rateLimit.resetSeconds));
    }
    if (result.retryAfterSeconds) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
}

/** Tests only: forget limiters so changed env limits take effect. */
export function resetApiRateLimiters() {
    memoryLimiters = null;
    redisLimiters = null;
}

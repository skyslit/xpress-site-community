import { createHmac, timingSafeEqual } from 'node:crypto'

const MAX_AGE_SECONDS = 20 * 60
const FUTURE_SKEW_SECONDS = 120
const TS_PATTERN = /^\d{1,10}$/

export type SignedLinkResult = 'ok' | 'invalid' | 'expired'

export function stripeHashSecret(): string | null {
    const secret = process.env.STRIPE_HASH_SECRET?.trim()
    return secret ? secret : null
}

export function signIntegrationLink(action: string, siteId: string, ts: string, secret: string): string {
    return createHmac('sha256', secret).update(`${action}.${siteId}.${ts}`).digest('hex')
}

export function checkSignedLink(action: string, siteId: string, ts: string, verify: string): SignedLinkResult {
    const secret = stripeHashSecret()
    if (!secret || !siteId || !TS_PATTERN.test(ts) || !verify) return 'invalid'

    const actual = Buffer.from(verify)
    const expected = Buffer.from(signIntegrationLink(action, siteId, ts, secret))
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return 'invalid'

    const issuedAt = Number(ts)
    const now = Math.floor(Date.now() / 1000)
    if (issuedAt > now + FUTURE_SKEW_SECONDS || issuedAt < now - MAX_AGE_SECONDS) return 'expired'
    return 'ok'
}

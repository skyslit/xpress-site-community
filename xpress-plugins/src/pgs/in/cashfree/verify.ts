import { createHmac, timingSafeEqual } from 'node:crypto'

const MAX_AGE_SECONDS = 20 * 60
const FUTURE_SKEW_SECONDS = 120
const TS_PATTERN = /^\d{1,10}$/

export type SignedLinkResult = 'ok' | 'invalid' | 'expired'

export const CHECKOUT_FIELDS = ['siteId', 'orderId', 'sessionId', 'mode', 'ts'] as const

export function cashfreeHashSecret(): string | null {
    const secret = process.env.CASHFREE_HASH_SECRET?.trim()
    return secret ? secret : null
}

export function signIntegrationLink(action: string, siteId: string, ts: string, secret: string): string {
    return createHmac('sha256', secret).update(`${action}.${siteId}.${ts}`).digest('hex')
}

function signaturesMatch(actual: string, expected: string): boolean {
    const left = Buffer.from(actual)
    const right = Buffer.from(expected)
    return left.length === right.length && timingSafeEqual(left, right)
}

function withinWindow(ts: string): SignedLinkResult {
    const issuedAt = Number(ts)
    const now = Math.floor(Date.now() / 1000)
    if (issuedAt > now + FUTURE_SKEW_SECONDS || issuedAt < now - MAX_AGE_SECONDS) return 'expired'
    return 'ok'
}

export function checkSignedLink(action: string, siteId: string, ts: string, verify: string): SignedLinkResult {
    const secret = cashfreeHashSecret()
    if (!secret || !siteId || !TS_PATTERN.test(ts) || !verify) return 'invalid'
    if (!signaturesMatch(verify, signIntegrationLink(action, siteId, ts, secret))) return 'invalid'
    return withinWindow(ts)
}

export function signCheckoutLink(fields: Record<string, string>, secret: string): string {
    const payload = ['payments/checkout', ...CHECKOUT_FIELDS.map((key) => fields[key] ?? '')].join('\n')
    return createHmac('sha256', secret).update(payload).digest('hex')
}

export function checkCheckoutLink(fields: Record<string, string>, verify: string): SignedLinkResult {
    const secret = cashfreeHashSecret()
    const ts = fields.ts || ''
    if (!secret || !fields.siteId || !TS_PATTERN.test(ts) || !verify) return 'invalid'
    if (!signaturesMatch(verify, signCheckoutLink(fields, secret))) return 'invalid'
    return withinWindow(ts)
}

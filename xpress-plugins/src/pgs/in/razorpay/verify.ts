import { createHmac, timingSafeEqual } from 'node:crypto'

const MAX_AGE_SECONDS = 20 * 60
const FUTURE_SKEW_SECONDS = 120
const TS_PATTERN = /^\d{1,10}$/

export type SignedLinkResult = 'ok' | 'invalid' | 'expired'

export function razorpayHashSecret(): string | null {
    const secret = process.env.RAZORPAY_HASH_SECRET?.trim()
    return secret ? secret : null
}

export function signIntegrationLink(action: string, siteId: string, ts: string, secret: string): string {
    return createHmac('sha256', secret).update(`${action}.${siteId}.${ts}`).digest('hex')
}

export const CHECKOUT_FIELDS = [
    'siteId',
    'reference',
    'orderId',
    'amount',
    'currency',
    'name',
    'email',
    'phone',
    'storeName',
    'themeColor',
    'successUrl',
    'cancelUrl',
    'ts',
] as const

export function signCheckoutLink(fields: Record<string, string>, secret: string): string {
    const payload = ['payments/checkout', ...CHECKOUT_FIELDS.map((key) => fields[key] ?? '')].join('\n')
    return createHmac('sha256', secret).update(payload).digest('hex')
}

export function checkCheckoutLink(fields: Record<string, string>, verify: string): SignedLinkResult {
    const secret = razorpayHashSecret()
    const ts = fields.ts || ''
    if (!secret || !fields.siteId || !TS_PATTERN.test(ts) || !verify) return 'invalid'

    const actual = Buffer.from(verify)
    const expected = Buffer.from(signCheckoutLink(fields, secret))
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return 'invalid'

    const issuedAt = Number(ts)
    const now = Math.floor(Date.now() / 1000)
    if (issuedAt > now + FUTURE_SKEW_SECONDS || issuedAt < now - MAX_AGE_SECONDS) return 'expired'
    return 'ok'
}

export function checkSignedLink(action: string, siteId: string, ts: string, verify: string): SignedLinkResult {
    const secret = razorpayHashSecret()
    if (!secret || !siteId || !TS_PATTERN.test(ts) || !verify) return 'invalid'

    const actual = Buffer.from(verify)
    const expected = Buffer.from(signIntegrationLink(action, siteId, ts, secret))
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return 'invalid'

    const issuedAt = Number(ts)
    const now = Math.floor(Date.now() / 1000)
    if (issuedAt > now + FUTURE_SKEW_SECONDS || issuedAt < now - MAX_AGE_SECONDS) return 'expired'
    return 'ok'
}

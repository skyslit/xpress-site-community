import express from 'express'
import { getStripeSecret } from './credentials'
import { renderPaymentMessage } from './page'
import { checkSignedLink, stripeHashSecret } from './verify'
import { pluginOrigin } from '../../../public-url'

const SESSION_PATTERN = /^cs_[A-Za-z0-9_]+$/
const POLL_WAIT_MS = 5 * 60 * 1000
const ZERO_DECIMAL = new Set([
    'bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf',
    'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf',
])

type SignedSiteFailure = { ok: false; status: number }

type StripeCharge = {
    created?: number
    payment_method_details?: { type?: string }
}

type StripeIntent = {
    id?: string
    latest_charge?: StripeCharge | string
}

type StripeSession = {
    id?: string
    url?: string | null
    status?: string
    payment_status?: string
    amount_total?: number
    currency?: string
    created?: number
    payment_intent?: string | StripeIntent
    metadata?: Record<string, string>
}

function queryValue(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function readSignedSite(
    req: express.Request,
    action: 'payments/start' | 'payments/reconcile',
): { ok: true; siteId: string } | SignedSiteFailure {
    if (!stripeHashSecret()) return { ok: false, status: 500 }
    const siteId = queryValue(req.query.siteId)
    const ts = queryValue(req.query.ts)
    const verify = queryValue(req.query.verify)
    const result = checkSignedLink(action, siteId, ts, verify)
    if (result !== 'ok') return { ok: false, status: 400 }
    return { ok: true, siteId }
}

function sendSignedFailure(res: express.Response, failure: SignedSiteFailure) {
    if (failure.status === 500) {
        return res.status(500).json({ error: 'Stripe connect is not configured' })
    }
    return res.status(400).json({ error: 'This connection link is invalid' })
}

function textField(body: Record<string, unknown>, key: string): string {
    const value = body[key]
    return typeof value === 'string' ? value.trim() : ''
}

function httpUrl(value: string): string | null {
    try {
        const url = new URL(value)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
        return url.toString()
    } catch {
        return null
    }
}

function rendererBaseUrl(): string {
    return (process.env.RENDERER_BASE_URL || 'http://127.0.0.1:3001').replace(/\/$/, '')
}

function minorUnits(amount: number, currency: string): number {
    if (ZERO_DECIMAL.has(currency.toLowerCase())) return Math.round(amount)
    return Math.round(amount * 100)
}

async function stripeRequest(
    secretKey: string,
    path: string,
    init?: { method?: string; body?: URLSearchParams },
): Promise<any> {
    const response = await fetch(`https://api.stripe.com/v1${path}`, {
        method: init?.method || 'GET',
        headers: {
            Authorization: `Bearer ${secretKey}`,
            ...(init?.body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        },
        body: init?.body,
    })
    const text = await response.text()
    let body: any = null
    try {
        body = text ? JSON.parse(text) : null
    } catch {
        body = null
    }
    if (!response.ok) {
        const description = typeof body?.error?.message === 'string' ? body.error.message : ''
        throw new Error(description || `Stripe request failed (${response.status})`)
    }
    return body
}

async function loadSession(secretKey: string, sessionId: string): Promise<StripeSession> {
    const path = `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=${encodeURIComponent('payment_intent.latest_charge')}`
    return stripeRequest(secretKey, path)
}

function paymentIntent(session: StripeSession): StripeIntent | null {
    if (!session.payment_intent || typeof session.payment_intent === 'string') return null
    return session.payment_intent
}

function latestCharge(session: StripeSession): StripeCharge | null {
    const charge = paymentIntent(session)?.latest_charge
    if (!charge || typeof charge === 'string') return null
    return charge
}

function paidAtIso(session: StripeSession): string {
    const created = latestCharge(session)?.created ?? session.created ?? 0
    return new Date(created * 1000).toISOString()
}

export function registerPaymentRoutes(router: express.Router) {
    router.post('/payments/start', async (req, res) => {
        const signed = readSignedSite(req, 'payments/start')
        if (signed.ok === false) return sendSignedFailure(res, signed)

        const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
        const customer = body.customer && typeof body.customer === 'object'
            ? body.customer as Record<string, unknown>
            : {}
        const orderId = textField(body, 'orderId')
        const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount)
        const currency = (textField(body, 'currency') || 'INR').toLowerCase()
        const storeName = textField(body, 'storeName') || 'Your Store'
        const successUrl = httpUrl(textField(body, 'successUrl'))
        const cancelUrl = httpUrl(textField(body, 'cancelUrl'))
        const customerEmail = textField(customer, 'email')

        if (!orderId || !Number.isFinite(amount) || amount < 1 || !successUrl || !cancelUrl) {
            return res.status(400).json({ error: 'Payment details are incomplete' })
        }

        try {
            const secretKey = await getStripeSecret(signed.siteId)
            if (!secretKey) return res.status(409).json({ error: 'Stripe is not connected' })

            const success = new URL(`${pluginOrigin(req)}/payments/callback`)
            success.searchParams.set('siteId', signed.siteId)
            const stripeSuccessUrl = `${success.toString()}&session_id={CHECKOUT_SESSION_ID}`
            const form = new URLSearchParams()
            form.set('mode', 'payment')
            form.set('success_url', stripeSuccessUrl)
            form.set('cancel_url', cancelUrl)
            form.set('client_reference_id', orderId.slice(0, 200))
            form.set('metadata[orderId]', orderId.slice(0, 500))
            form.set('metadata[siteId]', signed.siteId)
            form.set('metadata[successUrl]', successUrl.slice(0, 500))
            form.set('metadata[cancelUrl]', cancelUrl.slice(0, 500))
            form.set('line_items[0][quantity]', '1')
            form.set('line_items[0][price_data][currency]', currency)
            form.set('line_items[0][price_data][unit_amount]', String(minorUnits(amount, currency)))
            form.set('line_items[0][price_data][product_data][name]', storeName.slice(0, 250) || 'Order payment')
            if (customerEmail.includes('@')) form.set('customer_email', customerEmail)

            const created = await stripeRequest(secretKey, '/checkout/sessions', { method: 'POST', body: form }) as StripeSession
            const reference = typeof created.id === 'string' ? created.id : ''
            const url = typeof created.url === 'string' ? created.url : ''
            if (!reference || !url) return res.status(502).json({ error: 'Stripe did not return a payment page' })

            return res.json({ reference, url })
        } catch (error) {
            console.error('Error starting Stripe payment:', error)
            return res.status(502).json({ error: 'Failed to start Stripe payment' })
        }
    })

    router.get('/payments/callback', async (req, res) => {
        const siteId = queryValue(req.query.siteId)
        const sessionId = queryValue(req.query.session_id)
        if (!siteId || !SESSION_PATTERN.test(sessionId)) {
            return res.status(400).type('html').send(renderPaymentMessage(
                'Payment could not be confirmed',
                'The payment response was incomplete.',
            ))
        }

        try {
            const secretKey = await getStripeSecret(siteId)
            if (!secretKey) {
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment could not be confirmed',
                    'This store is not connected to Stripe.',
                ))
            }

            const session = await loadSession(secretKey, sessionId)
            const successUrl = httpUrl(session.metadata?.successUrl || '')
            const cancelUrl = httpUrl(session.metadata?.cancelUrl || '')
            if (session.metadata?.siteId && session.metadata.siteId !== siteId) {
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment could not be confirmed',
                    'This payment does not belong to the store.',
                ))
            }

            if (session.payment_status !== 'paid') {
                if (cancelUrl) return res.redirect(cancelUrl)
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment was not completed',
                    'You can return to checkout and try again.',
                ))
            }

            const response = await fetch(
                `${rendererBaseUrl()}/__internal/payment/process?orderId=${encodeURIComponent(sessionId)}&source=callback`,
            )
            const result = await response.json().catch(() => null) as { state?: string } | null
            if (!response.ok || !result?.state) {
                return res.status(502).type('html').send(renderPaymentMessage(
                    'Payment is still confirming',
                    'We could not finish confirming this payment. Return to the store and check the order in a moment.',
                ))
            }

            if (result.state === 'failed') {
                if (cancelUrl) return res.redirect(cancelUrl)
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment was not completed',
                    'You can return to checkout and try again.',
                ))
            }

            if (successUrl) return res.redirect(successUrl)
            return res.type('html').send(renderPaymentMessage(
                'Payment received',
                'You can return to the store to see your order.',
            ))
        } catch (error) {
            console.error('Error handling Stripe callback:', error)
            return res.status(502).type('html').send(renderPaymentMessage(
                'Payment is still confirming',
                'We could not finish confirming this payment. Return to the store and check the order in a moment.',
            ))
        }
    })

    router.get('/payments/reconcile', async (req, res) => {
        const signed = readSignedSite(req, 'payments/reconcile')
        if (signed.ok === false) return sendSignedFailure(res, signed)

        const reference = queryValue(req.query.reference)
        const source = queryValue(req.query.source) === 'callback' ? 'callback' : 'poll'
        if (!SESSION_PATTERN.test(reference)) {
            return res.status(400).json({ error: 'Payment reference is invalid' })
        }

        try {
            const secretKey = await getStripeSecret(signed.siteId)
            if (!secretKey) return res.status(409).json({ error: 'Stripe is not connected' })

            const session = await loadSession(secretKey, reference)
            if (session.payment_status !== 'paid') {
                if (session.status === 'expired') {
                    return res.json({ state: 'failed', paymentStatus: 'expired' })
                }
                return res.json({ state: 'pending' })
            }

            if (source === 'poll') {
                const createdAt = (latestCharge(session)?.created ?? session.created ?? 0) * 1000
                if (!createdAt || Date.now() - createdAt < POLL_WAIT_MS) {
                    return res.json({ state: 'pending' })
                }
            }

            const intent = paymentIntent(session)
            const paymentId = intent?.id || (typeof session.payment_intent === 'string' ? session.payment_intent : '')
            return res.json({
                state: 'paid',
                paymentId,
                amount: session.amount_total,
                currency: session.currency,
                method: latestCharge(session)?.payment_method_details?.type || 'card',
                paidAt: paidAtIso(session),
                captured: true,
            })
        } catch (error) {
            console.error('Error reconciling Stripe payment:', error)
            return res.status(502).json({ error: 'Failed to reconcile Stripe payment' })
        }
    })
}

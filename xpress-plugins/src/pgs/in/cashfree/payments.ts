import express from 'express'
import { cashfreeApiBase, getCashfreeKeys, type CashfreeKeys } from './credentials'
import { renderCheckoutPage, renderPaymentMessage } from './page'
import { CHECKOUT_FIELDS, cashfreeHashSecret, checkCheckoutLink, checkSignedLink, signCheckoutLink } from './verify'
import { pluginOrigin } from '../../../public-url'

const API_VERSION = '2025-01-01'
const ORDER_PATTERN = /^[A-Za-z0-9_-]{3,45}$/
const POLL_WAIT_MS = 5 * 60 * 1000

type SignedSiteFailure = { ok: false; status: number }

type CashfreeOrder = {
    order_id?: string
    order_status?: string
    order_amount?: number
    order_currency?: string
    payment_session_id?: string
    order_tags?: Record<string, string>
}

type CashfreePayment = {
    cf_payment_id?: string | number
    payment_status?: string
    payment_group?: string
    payment_time?: string
    payment_completion_time?: string
    is_captured?: boolean
}

function queryValue(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function readSignedSite(
    req: express.Request,
    action: 'payments/start' | 'payments/reconcile',
): { ok: true; siteId: string } | SignedSiteFailure {
    if (!cashfreeHashSecret()) return { ok: false, status: 500 }
    const siteId = queryValue(req.query.siteId)
    const ts = queryValue(req.query.ts)
    const verify = queryValue(req.query.verify)
    const result = checkSignedLink(action, siteId, ts, verify)
    if (result !== 'ok') return { ok: false, status: 400 }
    return { ok: true, siteId }
}

function sendSignedFailure(res: express.Response, failure: SignedSiteFailure) {
    if (failure.status === 500) {
        return res.status(500).json({ error: 'Cashfree connect is not configured' })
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

function lastTenDigits(phone: string): string {
    const digits = phone.replace(/\D/g, '')
    return digits.slice(-10)
}

async function cashfreeRequest(
    keys: CashfreeKeys,
    path: string,
    init?: { method?: string; body?: string },
): Promise<{ status: number; body: any }> {
    const response = await fetch(`${cashfreeApiBase(keys.environment)}${path}`, {
        method: init?.method || 'GET',
        headers: {
            'x-client-id': keys.clientId,
            'x-client-secret': keys.clientSecret,
            'x-api-version': API_VERSION,
            accept: 'application/json',
            ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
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
    return { status: response.status, body }
}

function checkoutPageUrl(req: express.Request, fields: Record<string, string>): string | null {
    const secret = cashfreeHashSecret()
    if (!secret) return null
    const ts = String(Math.floor(Date.now() / 1000))
    const signed = { ...fields, ts }
    const verify = signCheckoutLink(signed, secret)
    const url = new URL(`${pluginOrigin(req)}/payments/checkout`)
    for (const key of CHECKOUT_FIELDS) url.searchParams.set(key, signed[key] ?? '')
    url.searchParams.set('verify', verify)
    return url.toString()
}

function checkoutFields(req: express.Request): Record<string, string> {
    const fields: Record<string, string> = {}
    for (const key of CHECKOUT_FIELDS) fields[key] = queryValue(req.query[key])
    return fields
}

function successfulPayment(payments: CashfreePayment[]): CashfreePayment | null {
    return payments.find((payment) => payment.payment_status === 'SUCCESS') || null
}

function paymentAgeMs(payment: CashfreePayment): number {
    const stamp = Date.parse(payment.payment_completion_time || payment.payment_time || '')
    return Number.isFinite(stamp) ? stamp : 0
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
        const currency = (textField(body, 'currency') || 'INR').toUpperCase()
        const customerName = textField(customer, 'name') || 'Customer'
        const customerEmail = textField(customer, 'email')
        const phone = lastTenDigits(textField(customer, 'phone'))
        const successUrl = httpUrl(textField(body, 'successUrl'))
        const cancelUrl = httpUrl(textField(body, 'cancelUrl'))

        if (!ORDER_PATTERN.test(orderId) || !Number.isFinite(amount) || amount < 1 || phone.length !== 10 || !successUrl || !cancelUrl) {
            return res.status(400).json({ error: 'Payment details are incomplete' })
        }

        try {
            const keys = await getCashfreeKeys(signed.siteId)
            if (!keys) return res.status(409).json({ error: 'Cashfree is not connected' })

            const returnUrl = new URL(`${pluginOrigin(req)}/payments/callback`)
            returnUrl.searchParams.set('siteId', signed.siteId)
            returnUrl.searchParams.set('order_id', orderId)
            const created = await cashfreeRequest(keys, '/orders', {
                method: 'POST',
                body: JSON.stringify({
                    order_id: orderId,
                    order_amount: Math.round(amount * 100) / 100,
                    order_currency: currency,
                    customer_details: {
                        customer_id: orderId,
                        customer_phone: phone,
                        customer_name: customerName.slice(0, 100),
                        ...(customerEmail.includes('@') ? { customer_email: customerEmail } : {}),
                    },
                    order_meta: { return_url: returnUrl.toString() },
                    order_tags: {
                        successUrl: successUrl.slice(0, 255),
                        cancelUrl: cancelUrl.slice(0, 255),
                    },
                }),
            })
            if (created.status < 200 || created.status >= 300) {
                const message = typeof created.body?.message === 'string' ? created.body.message : 'Failed to start Cashfree payment'
                return res.status(502).json({ error: message })
            }

            const sessionId = typeof created.body?.payment_session_id === 'string' ? created.body.payment_session_id : ''
            const reference = typeof created.body?.order_id === 'string' ? created.body.order_id : ''
            if (!sessionId || !reference) return res.status(502).json({ error: 'Cashfree did not return a payment page' })

            const url = checkoutPageUrl(req, {
                siteId: signed.siteId,
                orderId: reference,
                sessionId,
                mode: keys.environment,
            })
            if (!url) return res.status(500).json({ error: 'Cashfree connect is not configured' })
            return res.json({ reference, url })
        } catch (error) {
            console.error('Error starting Cashfree payment:', error)
            return res.status(502).json({ error: 'Failed to start Cashfree payment' })
        }
    })

    router.get('/payments/checkout', (req, res) => {
        const fields = checkoutFields(req)
        const verified = checkCheckoutLink(fields, queryValue(req.query.verify))
        if (verified !== 'ok') {
            return res.status(400).type('html').send(renderPaymentMessage(
                'Payment link expired',
                'This payment page is no longer valid. Return to checkout and place the order again.',
            ))
        }
        if ((fields.mode !== 'sandbox' && fields.mode !== 'production') || !fields.sessionId || !ORDER_PATTERN.test(fields.orderId)) {
            return res.status(400).type('html').send(renderPaymentMessage(
                'Payment could not be opened',
                'The payment details were incomplete.',
            ))
        }
        return res.type('html').send(renderCheckoutPage({
            sessionId: fields.sessionId,
            mode: fields.mode,
        }))
    })

    router.get('/payments/callback', async (req, res) => {
        const siteId = queryValue(req.query.siteId)
        const orderId = queryValue(req.query.order_id)
        if (!siteId || !ORDER_PATTERN.test(orderId)) {
            return res.status(400).type('html').send(renderPaymentMessage(
                'Payment could not be confirmed',
                'The payment response was incomplete.',
            ))
        }

        try {
            const keys = await getCashfreeKeys(siteId)
            if (!keys) {
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment could not be confirmed',
                    'This store is not connected to Cashfree.',
                ))
            }

            const loaded = await cashfreeRequest(keys, `/orders/${encodeURIComponent(orderId)}`)
            const order = loaded.body as CashfreeOrder | null
            const successUrl = httpUrl(order?.order_tags?.successUrl || '')
            const cancelUrl = httpUrl(order?.order_tags?.cancelUrl || '')
            if (loaded.status < 200 || loaded.status >= 300 || !order) {
                return res.status(502).type('html').send(renderPaymentMessage(
                    'Payment is still confirming',
                    'We could not finish confirming this payment. Return to the store and check the order in a moment.',
                ))
            }

            if (order.order_status !== 'PAID') {
                if (cancelUrl) return res.redirect(cancelUrl)
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment was not completed',
                    'You can return to checkout and try again.',
                ))
            }

            const response = await fetch(
                `${rendererBaseUrl()}/__internal/payment/process?orderId=${encodeURIComponent(orderId)}&source=callback`,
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
            console.error('Error handling Cashfree callback:', error)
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
        if (!ORDER_PATTERN.test(reference)) {
            return res.status(400).json({ error: 'Payment reference is invalid' })
        }

        try {
            const keys = await getCashfreeKeys(signed.siteId)
            if (!keys) return res.status(409).json({ error: 'Cashfree is not connected' })

            const loaded = await cashfreeRequest(keys, `/orders/${encodeURIComponent(reference)}`)
            if (loaded.status < 200 || loaded.status >= 300) {
                return res.status(502).json({ error: 'Failed to reconcile Cashfree payment' })
            }
            const order = loaded.body as CashfreeOrder
            if (order.order_status === 'EXPIRED' || order.order_status === 'TERMINATED') {
                return res.json({ state: 'failed', paymentStatus: order.order_status })
            }
            if (order.order_status !== 'PAID') {
                return res.json({ state: 'pending' })
            }

            const paymentsResponse = await cashfreeRequest(keys, `/orders/${encodeURIComponent(reference)}/payments`)
            const payments: CashfreePayment[] = Array.isArray(paymentsResponse.body) ? paymentsResponse.body : []
            const payment = successfulPayment(payments)
            if (!payment) return res.json({ state: 'pending' })

            if (source === 'poll') {
                const paidAt = paymentAgeMs(payment)
                if (!paidAt || Date.now() - paidAt < POLL_WAIT_MS) {
                    return res.json({ state: 'pending' })
                }
            }

            const amount = Number(order.order_amount)
            return res.json({
                state: 'paid',
                paymentId: payment.cf_payment_id == null ? '' : String(payment.cf_payment_id),
                amount: Number.isFinite(amount) ? Math.round(amount * 100) : undefined,
                currency: order.order_currency,
                method: payment.payment_group || 'cashfree',
                paidAt: payment.payment_completion_time || payment.payment_time || new Date().toISOString(),
                captured: true,
            })
        } catch (error) {
            console.error('Error reconciling Cashfree payment:', error)
            return res.status(502).json({ error: 'Failed to reconcile Cashfree payment' })
        }
    })
}

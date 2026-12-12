import { createHmac, timingSafeEqual } from 'node:crypto'
import express from 'express'
import { getRazorpayKeys } from './credentials'
import { renderCheckoutPage, renderPaymentMessage } from './checkout-page'
import { CHECKOUT_FIELDS, checkCheckoutLink, checkSignedLink, razorpayHashSecret, signCheckoutLink } from './verify'
import { pluginOrigin } from '../../../public-url'

const REFERENCE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const POLL_WAIT_MS = 5 * 60 * 1000

type SignedSiteFailure = { ok: false; status: number }

function queryValue(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function readSignedSite(
    req: express.Request,
    action: 'payments/start' | 'payments/reconcile',
): { ok: true; siteId: string } | SignedSiteFailure {
    if (!razorpayHashSecret()) return { ok: false, status: 500 }
    const siteId = queryValue(req.query.siteId)
    const ts = queryValue(req.query.ts)
    const verify = queryValue(req.query.verify)
    const result = checkSignedLink(action, siteId, ts, verify)
    if (result !== 'ok') return { ok: false, status: 400 }
    return { ok: true, siteId }
}

function sendSignedFailure(res: express.Response, failure: SignedSiteFailure) {
    if (failure.status === 500) {
        return res.status(500).json({ error: 'Razorpay connect is not configured' })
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

function signaturesMatch(actual: string, expected: string): boolean {
    const left = Buffer.from(actual)
    const right = Buffer.from(expected)
    return left.length === right.length && timingSafeEqual(left, right)
}

type RazorpayPayment = {
    id?: string
    status?: string
    amount?: number
    currency?: string
    method?: string
    created_at?: number
}

async function razorpayRequest(
    keyId: string,
    keySecret: string,
    path: string,
    init?: { method?: string; body?: string },
): Promise<any> {
    const response = await fetch(`https://api.razorpay.com/v1${path}`, {
        method: init?.method || 'GET',
        headers: {
            Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
            'Content-Type': 'application/json',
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
        const description = typeof body?.error?.description === 'string' ? body.error.description : ''
        throw new Error(description || `Razorpay request failed (${response.status})`)
    }
    return body
}

function pluginCallbackUrl(req: express.Request, siteId: string, successUrl: string, cancelUrl: string): string {
    const url = new URL(`${pluginOrigin(req)}/payments/callback`)
    url.searchParams.set('siteId', siteId)
    url.searchParams.set('successUrl', successUrl)
    url.searchParams.set('cancelUrl', cancelUrl)
    return url.toString()
}

function checkoutPageUrl(req: express.Request, fields: Record<string, string>): string | null {
    const secret = razorpayHashSecret()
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

function rendererBaseUrl(): string {
    return (process.env.RENDERER_BASE_URL || 'http://127.0.0.1:3001').replace(/\/$/, '')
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
        const currency = textField(body, 'currency') || 'INR'
        const storeName = textField(body, 'storeName') || 'Your Store'
        const themeColor = textField(body, 'themeColor') || '#000000'
        const successUrl = httpUrl(textField(body, 'successUrl'))
        const cancelUrl = httpUrl(textField(body, 'cancelUrl'))
        const customerName = textField(customer, 'name')
        const customerEmail = textField(customer, 'email')
        const customerPhone = textField(customer, 'phone')

        if (!orderId || !Number.isFinite(amount) || amount < 1 || !successUrl || !cancelUrl) {
            return res.status(400).json({ error: 'Payment details are incomplete' })
        }

        try {
            const keys = await getRazorpayKeys(signed.siteId)
            if (!keys) return res.status(409).json({ error: 'Razorpay is not connected' })

            const created = await razorpayRequest(keys.keyId, keys.keySecret, '/orders', {
                method: 'POST',
                body: JSON.stringify({
                    amount: Math.round(amount * 100),
                    currency,
                    receipt: orderId.slice(0, 40),
                    notes: {
                        orderId,
                        siteId: signed.siteId,
                        customerName,
                        customerEmail,
                        customerPhone,
                    },
                }),
            })

            const reference = typeof created?.id === 'string' ? created.id : ''
            if (!reference) return res.status(502).json({ error: 'Razorpay did not return a payment reference' })

            const amountPaise = typeof created.amount === 'number' ? created.amount : Math.round(amount * 100)
            const url = checkoutPageUrl(req, {
                siteId: signed.siteId,
                reference,
                orderId,
                amount: String(amountPaise),
                currency: typeof created.currency === 'string' ? created.currency : currency,
                name: customerName,
                email: customerEmail,
                phone: customerPhone,
                storeName,
                themeColor,
                successUrl,
                cancelUrl,
            })
            if (!url) return res.status(500).json({ error: 'Razorpay connect is not configured' })

            return res.json({ reference, url })
        } catch (error) {
            console.error('Error starting Razorpay payment:', error)
            return res.status(502).json({ error: 'Failed to start Razorpay payment' })
        }
    })

    router.get('/payments/checkout', async (req, res) => {
        const fields = checkoutFields(req)
        const verified = checkCheckoutLink(fields, queryValue(req.query.verify))
        if (verified !== 'ok') {
            return res.status(400).type('html').send(renderPaymentMessage(
                'Payment link expired',
                'This payment page is no longer valid. Return to checkout and place the order again.',
            ))
        }

        const successUrl = httpUrl(fields.successUrl)
        const cancelUrl = httpUrl(fields.cancelUrl)
        const amount = Number(fields.amount)
        if (!REFERENCE_PATTERN.test(fields.reference) || !Number.isInteger(amount) || amount < 100 || !fields.currency || !successUrl || !cancelUrl) {
            return res.status(400).type('html').send(renderPaymentMessage(
                'Payment could not be opened',
                'The payment details were incomplete.',
            ))
        }

        try {
            const keys = await getRazorpayKeys(fields.siteId)
            if (!keys) {
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment could not be opened',
                    'This store is not connected to Razorpay.',
                ))
            }

            const html = renderCheckoutPage({
                keyId: keys.keyId,
                razorpayOrder: {
                    id: fields.reference,
                    amount,
                    currency: fields.currency,
                },
                orderId: fields.orderId,
                siteId: fields.siteId,
                customer: { name: fields.name, email: fields.email, phone: fields.phone },
                storeName: fields.storeName,
                themeColor: fields.themeColor,
                callbackUrl: pluginCallbackUrl(req, fields.siteId, successUrl, cancelUrl),
                cancelUrl,
            })
            return res.type('html').send(html)
        } catch (error) {
            console.error('Error opening Razorpay checkout:', error)
            return res.status(502).type('html').send(renderPaymentMessage(
                'Payment could not be opened',
                'Return to checkout and try again.',
            ))
        }
    })

    router.get('/payments/reconcile', async (req, res) => {
        const signed = readSignedSite(req, 'payments/reconcile')
        if (signed.ok === false) return sendSignedFailure(res, signed)

        const reference = queryValue(req.query.reference)
        const source = queryValue(req.query.source) === 'callback' ? 'callback' : 'poll'
        if (!REFERENCE_PATTERN.test(reference)) {
            return res.status(400).json({ error: 'Payment reference is invalid' })
        }

        try {
            const keys = await getRazorpayKeys(signed.siteId)
            if (!keys) return res.status(409).json({ error: 'Razorpay is not connected' })

            const order = await razorpayRequest(keys.keyId, keys.keySecret, `/orders/${encodeURIComponent(reference)}`)
            const payments = await razorpayRequest(keys.keyId, keys.keySecret, `/orders/${encodeURIComponent(reference)}/payments`)
            const items: RazorpayPayment[] = Array.isArray(payments?.items) ? payments.items : []
            const last = items.length > 0 ? items[items.length - 1] : null

            if (source === 'poll') {
                const createdAt = typeof last?.created_at === 'number' ? last.created_at * 1000 : 0
                if (order?.status !== 'paid' || !last || Date.now() - createdAt < POLL_WAIT_MS) {
                    return res.json({ state: 'pending' })
                }
            }

            const payment = items.find((item) => item.status === 'captured')
                || items.find((item) => item.status === 'authorized')
            if (!payment || !payment.id) {
                if (last?.status === 'failed' || last?.status === 'refunded') {
                    return res.json({ state: 'failed', paymentStatus: last.status })
                }
                return res.json({ state: 'pending' })
            }

            return res.json({
                state: 'paid',
                paymentId: payment.id,
                amount: payment.amount,
                currency: payment.currency,
                method: payment.method,
                paidAt: new Date((payment.created_at || 0) * 1000).toISOString(),
                captured: payment.status === 'captured',
            })
        } catch (error) {
            console.error('Error reconciling Razorpay payment:', error)
            return res.status(502).json({ error: 'Failed to reconcile Razorpay payment' })
        }
    })

    router.get('/payments/callback', async (req, res) => {
        const siteId = queryValue(req.query.siteId)
        const orderId = queryValue(req.query.razorpay_order_id)
        const paymentId = queryValue(req.query.razorpay_payment_id)
        const signature = queryValue(req.query.razorpay_signature)
        const successUrl = httpUrl(queryValue(req.query.successUrl))
        const cancelUrl = httpUrl(queryValue(req.query.cancelUrl))

        if (!siteId || !orderId || !paymentId || !signature) {
            return res.status(400).type('html').send(renderPaymentMessage(
                'Payment could not be confirmed',
                'The payment response was incomplete.',
            ))
        }

        try {
            const keys = await getRazorpayKeys(siteId)
            if (!keys) {
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment could not be confirmed',
                    'This store is not connected to Razorpay.',
                ))
            }

            const expected = createHmac('sha256', keys.keySecret).update(`${orderId}|${paymentId}`).digest('hex')
            if (!signaturesMatch(signature, expected)) {
                return res.status(400).type('html').send(renderPaymentMessage(
                    'Payment could not be confirmed',
                    'The payment signature did not match.',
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
            console.error('Error handling Razorpay callback:', error)
            return res.status(502).type('html').send(renderPaymentMessage(
                'Payment is still confirming',
                'We could not finish confirming this payment. Return to the store and check the order in a moment.',
            ))
        }
    })
}

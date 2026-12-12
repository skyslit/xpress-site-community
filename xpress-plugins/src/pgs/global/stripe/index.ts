import express from 'express'
import {
    disconnectStripe,
    getStripeConnectionStatus,
    saveStripeCredentials,
    testStripeCredentials,
} from './credentials'
import {
    renderConnectForm,
    renderConnected,
    renderExpiredLink,
    renderInvalidLink,
    renderNotConfigured,
} from './page'
import { registerPaymentRoutes } from './payments'
import { checkSignedLink, stripeHashSecret } from './verify'

const router = express.Router()

router.use(express.urlencoded({ extended: false }))
registerPaymentRoutes(router)

const MISSING_KEY = {
    title: 'Add your secret key',
    body: 'Enter the secret key from your Stripe dashboard to continue.',
}

const KEY_REJECTED = {
    title: 'That key was not accepted',
    body: 'Check the secret key in your Stripe dashboard, then try again.',
}

const SAVE_FAILED = {
    title: "Couldn't save the connection",
    body: 'Stripe accepted the key, but it was not saved. Try again in a moment.',
}

function queryValue(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function bodyValue(body: unknown, key: string): string {
    if (!body || typeof body !== 'object' || !(key in body)) return ''
    const value = (body as Record<string, unknown>)[key]
    return typeof value === 'string' ? value : ''
}

type SignedSiteFailure = { ok: false; status: number; reason: 'unconfigured' | 'invalid' | 'expired' }

function readSignedSite(
    req: express.Request,
    action: 'connect' | 'status' | 'disconnect',
): { ok: true; siteId: string; ts: string } | SignedSiteFailure {
    if (!stripeHashSecret()) return { ok: false, status: 500, reason: 'unconfigured' }
    const siteId = queryValue(req.query.siteId)
    const ts = queryValue(req.query.ts)
    const verify = queryValue(req.query.verify)
    const result = checkSignedLink(action, siteId, ts, verify)
    if (result === 'expired') return { ok: false, status: 400, reason: 'expired' }
    if (result !== 'ok') return { ok: false, status: 400, reason: 'invalid' }
    return { ok: true, siteId, ts }
}

function sendHtmlFailure(res: express.Response, failure: SignedSiteFailure) {
    if (failure.reason === 'unconfigured') return res.status(500).type('html').send(renderNotConfigured())
    if (failure.reason === 'expired') return res.status(400).type('html').send(renderExpiredLink())
    return res.status(400).type('html').send(renderInvalidLink())
}

function sendJsonFailure(res: express.Response, status: number) {
    if (status === 500) {
        return res.status(500).json({ error: 'Stripe connect is not configured' })
    }
    return res.status(400).json({ error: 'This connection link is invalid' })
}

router.get('/connect', (req, res) => {
    const signed = readSignedSite(req, 'connect')
    if (signed.ok === false) return sendHtmlFailure(res, signed)

    return res.type('html').send(renderConnectForm({
        siteId: signed.siteId,
        ts: signed.ts,
        verify: queryValue(req.query.verify),
        secretKey: '',
        error: null,
    }))
})

router.post('/connect', async (req, res) => {
    const signed = readSignedSite(req, 'connect')
    if (signed.ok === false) return sendHtmlFailure(res, signed)

    const verify = queryValue(req.query.verify)
    const ts = signed.ts
    const secretKey = bodyValue(req.body, 'secretKey').trim()
    if (!secretKey) {
        return res.status(400).type('html').send(renderConnectForm({
            siteId: signed.siteId,
            ts,
            verify,
            secretKey: '',
            error: MISSING_KEY,
        }))
    }

    const valid = await testStripeCredentials(secretKey)
    if (!valid) {
        return res.status(400).type('html').send(renderConnectForm({
            siteId: signed.siteId,
            ts,
            verify,
            secretKey: '',
            error: KEY_REJECTED,
        }))
    }

    try {
        await saveStripeCredentials(signed.siteId, secretKey)
    } catch (error) {
        console.error('Error saving Stripe credentials:', error)
        return res.status(500).type('html').send(renderConnectForm({
            siteId: signed.siteId,
            ts,
            verify,
            secretKey: '',
            error: SAVE_FAILED,
        }))
    }

    return res.type('html').send(renderConnected())
})

router.get('/status', async (req, res) => {
    const signed = readSignedSite(req, 'status')
    if (signed.ok === false) return sendJsonFailure(res, signed.status)

    try {
        const status = await getStripeConnectionStatus(signed.siteId)
        return res.json(status)
    } catch (error) {
        console.error('Error reading Stripe connection status:', error)
        return res.status(500).json({ error: 'Failed to read connection status' })
    }
})

router.post('/disconnect', async (req, res) => {
    const signed = readSignedSite(req, 'disconnect')
    if (signed.ok === false) return sendJsonFailure(res, signed.status)

    try {
        const status = await disconnectStripe(signed.siteId)
        return res.json(status)
    } catch (error) {
        console.error('Error disconnecting Stripe:', error)
        return res.status(500).json({ error: 'Failed to disconnect Stripe' })
    }
})

export default router

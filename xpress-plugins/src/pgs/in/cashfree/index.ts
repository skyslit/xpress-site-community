import express from 'express'
import {
    disconnectCashfree,
    getCashfreeConnectionStatus,
    saveCashfreeCredentials,
    testCashfreeCredentials,
    type CashfreeEnvironment,
} from './credentials'
import {
    renderConnectForm,
    renderConnected,
    renderExpiredLink,
    renderInvalidLink,
    renderNotConfigured,
} from './page'
import { registerPaymentRoutes } from './payments'
import { cashfreeHashSecret, checkSignedLink } from './verify'

const router = express.Router()

router.use(express.urlencoded({ extended: false }))
registerPaymentRoutes(router)

const MISSING_KEYS = {
    title: 'Add both keys',
    body: 'Enter your App ID and secret key to continue.',
}

const KEYS_REJECTED = {
    title: 'Those keys were not accepted',
    body: 'Check the App ID, secret key, and environment in your Cashfree dashboard, then try again.',
}

const SAVE_FAILED = {
    title: "Couldn't save the connection",
    body: 'Cashfree accepted the keys, but they were not saved. Try again in a moment.',
}

function queryValue(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function bodyValue(body: unknown, key: string): string {
    if (!body || typeof body !== 'object' || !(key in body)) return ''
    const value = (body as Record<string, unknown>)[key]
    return typeof value === 'string' ? value : ''
}

function environmentValue(value: string): CashfreeEnvironment {
    return value === 'production' ? 'production' : 'sandbox'
}

type SignedSiteFailure = { ok: false; status: number; reason: 'unconfigured' | 'invalid' | 'expired' }

function readSignedSite(
    req: express.Request,
    action: 'connect' | 'status' | 'disconnect',
): { ok: true; siteId: string; ts: string } | SignedSiteFailure {
    if (!cashfreeHashSecret()) return { ok: false, status: 500, reason: 'unconfigured' }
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
        return res.status(500).json({ error: 'Cashfree connect is not configured' })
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
        clientId: '',
        clientSecret: '',
        environment: 'production',
        error: null,
    }))
})

router.post('/connect', async (req, res) => {
    const signed = readSignedSite(req, 'connect')
    if (signed.ok === false) return sendHtmlFailure(res, signed)

    const verify = queryValue(req.query.verify)
    const ts = signed.ts
    const clientId = bodyValue(req.body, 'clientId').trim()
    const clientSecret = bodyValue(req.body, 'clientSecret').trim()
    const environment = environmentValue(bodyValue(req.body, 'environment'))
    if (!clientId || !clientSecret) {
        return res.status(400).type('html').send(renderConnectForm({
            siteId: signed.siteId,
            ts,
            verify,
            clientId,
            clientSecret: '',
            environment,
            error: MISSING_KEYS,
        }))
    }

    const valid = await testCashfreeCredentials(clientId, clientSecret, environment)
    if (!valid) {
        return res.status(400).type('html').send(renderConnectForm({
            siteId: signed.siteId,
            ts,
            verify,
            clientId,
            clientSecret: '',
            environment,
            error: KEYS_REJECTED,
        }))
    }

    try {
        await saveCashfreeCredentials(signed.siteId, clientId, clientSecret, environment)
    } catch (error) {
        console.error('Error saving Cashfree credentials:', error)
        return res.status(500).type('html').send(renderConnectForm({
            siteId: signed.siteId,
            ts,
            verify,
            clientId,
            clientSecret: '',
            environment,
            error: SAVE_FAILED,
        }))
    }

    return res.type('html').send(renderConnected())
})

router.get('/status', async (req, res) => {
    const signed = readSignedSite(req, 'status')
    if (signed.ok === false) return sendJsonFailure(res, signed.status)

    try {
        const status = await getCashfreeConnectionStatus(signed.siteId)
        return res.json(status)
    } catch (error) {
        console.error('Error reading Cashfree connection status:', error)
        return res.status(500).json({ error: 'Failed to read connection status' })
    }
})

router.post('/disconnect', async (req, res) => {
    const signed = readSignedSite(req, 'disconnect')
    if (signed.ok === false) return sendJsonFailure(res, signed.status)

    try {
        const status = await disconnectCashfree(signed.siteId)
        return res.json(status)
    } catch (error) {
        console.error('Error disconnecting Cashfree:', error)
        return res.status(500).json({ error: 'Failed to disconnect Cashfree' })
    }
})

export default router

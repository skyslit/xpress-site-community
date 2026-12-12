import express from 'express'
import { getDb } from '../../../db'
import {
    cleanupShiprocket,
    disconnectShiprocket,
    saveShiprocketCredentials,
    shiprocketConnected,
    testShiprocketConnection,
} from './credentials'
import { bookingPageModel, renderBookingPage, renderConnected, renderConnectForm, renderMessage } from './page'
import { ShiprocketProvider } from './provider'
import {
    PAGE_FIELDS,
    checkPageLink,
    checkSignedLink,
    shiprocketHashSecret,
    signIntegrationLink,
    signPageLink,
} from './verify'
import { pluginOrigin } from '../../../public-url'

const router = express.Router()
const provider = new ShiprocketProvider()
const ORDERS = 'shiprocket_orders'

router.use(express.urlencoded({ extended: false }))

function queryValue(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function bodyValue(body: unknown, key: string): string {
    if (!body || typeof body !== 'object' || !(key in body)) return ''
    const value = (body as Record<string, unknown>)[key]
    return typeof value === 'string' ? value : ''
}

function apiBaseUrl(): string {
    return (process.env.API_BASE_URL || 'http://127.0.0.1:3081').replace(/\/$/, '')
}

function pageFields(req: express.Request): Record<string, string> {
    const fields: Record<string, string> = {}
    for (const key of PAGE_FIELDS) fields[key] = queryValue(req.query[key])
    return fields
}

function pageDenied(res: express.Response, result: string) {
    const title = result === 'expired' ? 'This page has expired' : 'This page is invalid'
    return res.status(400).type('html').send(renderMessage(title, 'Go back and open Schedule pickup again.'))
}

function readPage(req: express.Request): { ok: true; siteId: string; orderId: string } | { ok: false; result: string } {
    const fields = pageFields(req)
    const result = checkPageLink(fields, queryValue(req.query.verify))
    if (result !== 'ok') return { ok: false, result }
    return { ok: true, siteId: fields.siteId, orderId: fields.orderId }
}

async function loadSnapshot(siteId: string, orderId: string) {
    const doc = await getDb().collection(ORDERS).findOne({ siteId, orderId })
    const snapshot = doc?.bookingSnapshot
    if (!snapshot || typeof snapshot !== 'object') return null
    return { doc, snapshot: snapshot as Record<string, any> }
}

router.get('/connect', (req, res) => {
    const siteId = queryValue(req.query.siteId)
    const ts = queryValue(req.query.ts)
    const verify = queryValue(req.query.verify)
    if (!shiprocketHashSecret()) return res.status(500).type('html').send(renderMessage('Shiprocket is not configured', 'The connect secret is missing on this server.'))
    const result = checkSignedLink('connect', siteId, ts, verify)
    if (result !== 'ok') return res.status(400).type('html').send(renderMessage('Invalid link', 'Go back and open Connect again.'))
    return res.type('html').send(renderConnectForm({ siteId, ts, verify, email: '', error: null }))
})

router.post('/connect', async (req, res) => {
    const siteId = queryValue(req.query.siteId)
    const ts = queryValue(req.query.ts)
    const verify = queryValue(req.query.verify)
    const result = checkSignedLink('connect', siteId, ts, verify)
    if (result !== 'ok') return res.status(400).type('html').send(renderMessage('Invalid link', 'Go back and open Connect again.'))
    const email = bodyValue(req.body, 'email').trim()
    const password = bodyValue(req.body, 'password')
    if (!email || !password) {
        return res.status(400).type('html').send(renderConnectForm({ siteId, ts, verify, email, error: 'Enter the API user email and password.' }))
    }
    const tested = await testShiprocketConnection(email, password)
    if (!tested.success) {
        return res.status(400).type('html').send(renderConnectForm({
            siteId,
            ts,
            verify,
            email,
            error: tested.errors.join(' ') || 'Those credentials were not accepted.',
        }))
    }
    try {
        await saveShiprocketCredentials(siteId, email, password)
    } catch (error) {
        console.error('Error saving Shiprocket credentials:', error)
        return res.status(500).type('html').send(renderConnectForm({
            siteId,
            ts,
            verify,
            email,
            error: 'Shiprocket accepted the login, but it was not saved. Try again.',
        }))
    }
    return res.type('html').send(renderConnected())
})

router.get('/status', async (req, res) => {
    const siteId = queryValue(req.query.siteId)
    const result = checkSignedLink('status', siteId, queryValue(req.query.ts), queryValue(req.query.verify))
    if (result !== 'ok') return res.status(400).json({ error: 'This connection link is invalid' })
    return res.json({ connected: await shiprocketConnected(siteId) })
})

router.post('/disconnect', async (req, res) => {
    const siteId = queryValue(req.query.siteId)
    const result = checkSignedLink('disconnect', siteId, queryValue(req.query.ts), queryValue(req.query.verify))
    if (result !== 'ok') return res.status(400).json({ error: 'This connection link is invalid' })
    await disconnectShiprocket(siteId)
    return res.json({ connected: false })
})

router.post('/cleanup', async (req, res) => {
    const siteId = queryValue(req.query.siteId)
    const result = checkSignedLink('cleanup', siteId, queryValue(req.query.ts), queryValue(req.query.verify))
    if (result !== 'ok') return res.status(400).json({ error: 'This connection link is invalid' })
    await cleanupShiprocket(siteId)
    return res.json({ ok: true })
})

router.post('/shipments/book', async (req, res) => {
    if (!shiprocketHashSecret()) return res.status(500).json({ error: 'Shiprocket is not configured' })
    const siteId = queryValue(req.query.siteId)
    const result = checkSignedLink('shipments/book', siteId, queryValue(req.query.ts), queryValue(req.query.verify))
    if (result !== 'ok') return res.status(400).json({ error: 'This booking link is invalid' })
    const snapshot = req.body && typeof req.body === 'object' ? req.body as Record<string, any> : {}
    const orderId = typeof snapshot.orderId === 'string' ? snapshot.orderId : ''
    const items = snapshot.xpressOrder?.items
    if (!orderId || snapshot.status !== 'confirmed' || snapshot.hasLabel === true || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'This order cannot be booked' })
    }
    if (!String(snapshot.pickupPostcode || '').trim()) {
        return res.status(400).json({ error: 'Store pickup pincode is required in delivery settings' })
    }
    if (!(await shiprocketConnected(siteId))) return res.status(409).json({ error: 'Shiprocket is not connected' })

    await getDb().collection(ORDERS).updateOne(
        { siteId, orderId },
        {
            $set: { siteId, orderId, bookingSnapshot: snapshot, bookingUpdatedAt: new Date() },
            $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true },
    )

    const secret = shiprocketHashSecret()
    if (!secret) return res.status(500).json({ error: 'Shiprocket is not configured' })
    const ts = String(Math.floor(Date.now() / 1000))
    const fields = { siteId, orderId, ts }
    const verify = signPageLink(fields, secret)
    const url = new URL(`${pluginOrigin(req)}/shipments/page`)
    for (const key of PAGE_FIELDS) url.searchParams.set(key, fields[key] ?? '')
    url.searchParams.set('verify', verify)
    return res.json({ url: url.toString() })
})

router.get('/shipments/page', async (req, res) => {
    const signed = readPage(req)
    if (signed.ok === false) return pageDenied(res, signed.result)
    if (queryValue(req.query.done) === '1') {
        return res.type('html').send(renderMessage('Pickup scheduled', 'The label and manifest are ready on the order. You can close this page.', 'success'))
    }
    const loaded = await loadSnapshot(signed.siteId, signed.orderId)
    if (!loaded) {
        return res.status(404).type('html').send(renderMessage('This booking could not be found', 'Go back and open Schedule pickup again.'))
    }
    const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?') + 1) : ''
    return res.type('html').send(renderBookingPage(query, bookingPageModel(loaded.snapshot)))
})

router.get('/shipments/locations', async (req, res) => {
    const signed = readPage(req)
    if (signed.ok === false) return res.status(400).json({ error: 'This booking page is invalid' })
    const loaded = await loadSnapshot(signed.siteId, signed.orderId)
    if (!loaded) return res.status(404).json({ error: 'This booking could not be found' })
    try {
        const locations = await provider.fetchAllPickupLocations(signed.siteId)
        const weight = loaded.snapshot.xpressOrder?.deliveryMeta?.totalWeightGrams
            ? String(Number(loaded.snapshot.xpressOrder.deliveryMeta.totalWeightGrams) / 1000)
            : '0.5'
        return res.json({ locations, weight })
    } catch (error) {
        console.error('Error loading Shiprocket pickup locations:', error)
        return res.status(502).json({ error: error instanceof Error ? error.message : 'Failed to load pickup locations' })
    }
})

router.post('/shipments/locations', async (req, res) => {
    const signed = readPage(req)
    if (signed.ok === false) return res.status(400).json({ error: 'This booking page is invalid' })
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
    const required = ['name', 'email', 'phone', 'address', 'city', 'state', 'pin_code']
    if (required.some((key) => typeof body[key] !== 'string' || !String(body[key]).trim())) {
        return res.status(400).json({ error: 'Pickup location details are incomplete' })
    }
    try {
        const created = await provider.createPickupLocation(signed.siteId, body)
        return res.json(created || { ok: true })
    } catch (error) {
        console.error('Error creating Shiprocket pickup location:', error)
        return res.status(502).json({ error: error instanceof Error ? error.message : 'Failed to create pickup location' })
    }
})

router.post('/shipments/rates', async (req, res) => {
    const signed = readPage(req)
    if (signed.ok === false) return res.status(400).json({ error: 'This booking page is invalid' })
    const loaded = await loadSnapshot(signed.siteId, signed.orderId)
    if (!loaded) return res.status(404).json({ error: 'This booking could not be found' })
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
    const pickupLocationId = Number(body.pickupLocationId)
    const weight = typeof body.weight === 'string' ? body.weight : ''
    if (!pickupLocationId || !weight) return res.status(400).json({ error: 'Choose a pickup location and weight' })
    try {
        const location = await provider.fetchPickupLocationById(signed.siteId, pickupLocationId)
        const pickupPostcode = String(location?.pin_code || loaded.snapshot.pickupPostcode || '')
        const deliveryPostcode = String(loaded.snapshot.xpressOrder?.deliveryAddress?.pinCode || '')
        const rates = await provider.getCourierRates(signed.siteId, {
            pickup_postcode: pickupPostcode,
            delivery_postcode: deliveryPostcode,
            weight,
            cod: loaded.snapshot.xpressOrder?.paymentMethod?.type === 'cod',
            declared_value: Number(loaded.snapshot.xpressOrder?.pricing?.totalWithTax || 0),
        })
        return res.json(rates)
    } catch (error) {
        console.error('Error loading Shiprocket rates:', error)
        return res.status(502).json({ error: error instanceof Error ? error.message : 'Failed to load courier rates' })
    }
})

router.post('/shipments/confirm', async (req, res) => {
    const signed = readPage(req)
    if (signed.ok === false) return res.status(400).json({ error: 'This booking page is invalid' })
    const loaded = await loadSnapshot(signed.siteId, signed.orderId)
    if (!loaded) return res.status(404).json({ error: 'This booking could not be found' })
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
    const pickupLocationId = Number(body.pickupLocationId)
    const weight = typeof body.weight === 'string' ? body.weight : ''
    const length = Number(body.length)
    const breadth = Number(body.breadth)
    const height = Number(body.height)
    const boxName = typeof body.boxName === 'string' && body.boxName.trim() ? body.boxName.trim() : 'Parcel'
    const courierCompanyId = typeof body.courierCompanyId === 'string' ? body.courierCompanyId : String(body.courierCompanyId || '')
    if (!pickupLocationId || !courierCompanyId || !(Number(weight) >= 0.1) || !(length > 0) || !(breadth > 0) || !(height > 0)) {
        return res.status(400).json({ error: 'Parcel details are incomplete' })
    }
    try {
        const account = await provider.getAccountStatus(signed.siteId, pickupLocationId)
        const rate = Number(body.rate)
        if (!account.pickupAddressVerified) {
            return res.status(400).json({ error: 'Verify this pickup address in Shiprocket before scheduling pickup' })
        }
        if (Number.isFinite(rate) && account.accountBalance < rate) {
            return res.status(400).json({ error: 'Recharge the Shiprocket wallet before scheduling this pickup' })
        }
        const booked = await provider.schedulePickup({
            siteId: signed.siteId,
            orderId: signed.orderId,
            xpressOrder: loaded.snapshot.xpressOrder,
            pickupLocationId,
            selectedCourierCompanyId: courierCompanyId,
            overrideInput: { weight, length, breadth, height, boxName },
        })
        await recordShipment(signed.siteId, {
            orderId: signed.orderId,
            shipmentProvider: 'shiprocket',
            labelUrl: booked.labelUrl,
            manifestUrl: booked.manifestUrl,
            pickupScheduledDate: booked.pickupScheduledDate,
            shippingWeight: weight,
            shippingLength: length,
            shippingBreadth: breadth,
            shippingHeight: height,
            shippingBoxName: boxName,
            courier: booked.courierName,
            trackingId: booked.trackingId,
        })
        return res.json({ ok: true })
    } catch (error) {
        console.error('Error scheduling Shiprocket pickup:', error)
        return res.status(502).json({ error: error instanceof Error ? error.message : 'Failed to schedule pickup' })
    }
})

router.post('/shipments/boxes', async (req, res) => {
    const signed = readPage(req)
    if (signed.ok === false) return res.status(400).json({ error: 'This booking page is invalid' })
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
    const lengthCm = Number(body.lengthCm)
    const breadthCm = Number(body.breadthCm)
    const heightCm = Number(body.heightCm)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!(lengthCm > 0) || !(breadthCm > 0) || !(heightCm > 0)) {
        return res.status(400).json({ error: 'Enter the length, breadth, and height for the custom box.' })
    }
    try {
        const saved = await saveCustomBox(signed.siteId, { name, lengthCm, breadthCm, heightCm })
        return res.json(saved)
    } catch (error) {
        console.error('Error saving custom box:', error)
        return res.status(502).json({ error: error instanceof Error ? error.message : 'Failed to save the custom box' })
    }
})

async function saveCustomBox(siteId: string, box: { name: string; lengthCm: number; breadthCm: number; heightCm: number }) {
    const saved = await postSignedShipment(siteId, 'shipments/saved-box', {
        shipmentProvider: 'shiprocket',
        name: box.name,
        lengthCm: box.lengthCm,
        breadthCm: box.breadthCm,
        heightCm: box.heightCm,
    })
    return saved
}

async function recordShipment(siteId: string, body: Record<string, unknown>) {
    await postSignedShipment(siteId, 'shipments/record', body)
}

async function postSignedShipment(siteId: string, action: string, body: Record<string, unknown>) {
    const secret = shiprocketHashSecret()
    if (!secret) throw new Error('Shiprocket is not configured')
    const ts = String(Math.floor(Date.now() / 1000))
    const verify = signIntegrationLink(action, siteId, ts, secret)
    const url = new URL(`${apiBaseUrl()}/__internal/${action}`)
    url.searchParams.set('siteId', siteId)
    url.searchParams.set('ts', ts)
    url.searchParams.set('verify', verify)
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
    const payload = await response.json().catch(() => null) as { error?: string } | null
    if (!response.ok) throw new Error(payload?.error || 'The request failed')
    return payload
}

export default router

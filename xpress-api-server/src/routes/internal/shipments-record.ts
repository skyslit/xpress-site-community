import express from 'express'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { signIntegrationConnect } from '../../services/integration-connect'
import { saveSavedBox } from '../../services/store-saved-boxes'
import { saveSavedBoxBodySchema } from '../../services/store-saved-boxes/schemas'
import { timingSafeEqual } from 'crypto'

const router = express.Router()

function queryValue(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function text(body: Record<string, unknown>, key: string): string {
  const value = body[key]
  return typeof value === 'string' ? value.trim() : ''
}

function signaturesMatch(actual: string, expected: string): boolean {
  const left = Buffer.from(actual)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

router.post('/shipments/record', async (req, res) => {
  const siteId = queryValue(req.query.siteId)
  const ts = queryValue(req.query.ts)
  const verify = queryValue(req.query.verify)
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
  const orderId = text(body, 'orderId')
  const shipmentProvider = text(body, 'shipmentProvider')
  if (!/^[a-f\d]{24}$/i.test(siteId) || !/^[a-f\d]{24}$/i.test(orderId) || !shipmentProvider || !/^\d{1,10}$/.test(ts) || !verify) {
    return res.status(400).json({ error: 'Shipment details are incomplete' })
  }

  const provider = await getDb().collection('shipment_providers').findOne(
    { id: shipmentProvider },
    { projection: { hashSecret: 1 } },
  )
  const hashSecret = typeof provider?.hashSecret === 'string' ? provider.hashSecret.trim() : ''
  if (!hashSecret) return res.status(400).json({ error: 'Shipment provider was not found' })
  const expected = signIntegrationConnect('shipments/record', siteId, Number(ts), hashSecret)
  if (!signaturesMatch(verify, expected)) return res.status(400).json({ error: 'This shipment update is invalid' })

  const issuedAt = Number(ts)
  const now = Math.floor(Date.now() / 1000)
  if (issuedAt > now + 120 || issuedAt < now - 20 * 60) {
    return res.status(400).json({ error: 'This shipment update has expired' })
  }

  const order = await getDb().collection('orders').findOne({
    _id: ObjectId.createFromHexString(orderId),
    siteId,
  })
  if (!order) return res.status(404).json({ error: 'Order not found' })
  if (String(order.status ?? '').toLowerCase() !== 'confirmed') {
    return res.status(400).json({ error: 'Order must be confirmed before scheduling pickup' })
  }

  await getDb().collection('orders').updateOne(
    { _id: ObjectId.createFromHexString(orderId), siteId },
    {
      $set: {
        shipmentProvider,
        labelUrl: text(body, 'labelUrl'),
        manifestUrl: text(body, 'manifestUrl'),
        pickupScheduledDate: text(body, 'pickupScheduledDate'),
        shippingWeight: text(body, 'shippingWeight'),
        shippingLength: Number(body.shippingLength),
        shippingBreadth: Number(body.shippingBreadth),
        shippingHeight: Number(body.shippingHeight),
        shippingBoxName: text(body, 'shippingBoxName'),
        shippingSettings: {
          courier: text(body, 'courier'),
          trackingId: text(body, 'trackingId'),
        },
      },
    },
  )
  return res.json({ ok: true })
})

router.post('/shipments/saved-box', async (req, res) => {
  const siteId = queryValue(req.query.siteId)
  const ts = queryValue(req.query.ts)
  const verify = queryValue(req.query.verify)
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
  const shipmentProvider = text(body, 'shipmentProvider')
  if (!/^[a-f\d]{24}$/i.test(siteId) || !shipmentProvider || !/^\d{1,10}$/.test(ts) || !verify) {
    return res.status(400).json({ error: 'Box details are incomplete' })
  }

  const provider = await getDb().collection('shipment_providers').findOne(
    { id: shipmentProvider },
    { projection: { hashSecret: 1 } },
  )
  const hashSecret = typeof provider?.hashSecret === 'string' ? provider.hashSecret.trim() : ''
  if (!hashSecret) return res.status(400).json({ error: 'Shipment provider was not found' })
  const expected = signIntegrationConnect('shipments/saved-box', siteId, Number(ts), hashSecret)
  if (!signaturesMatch(verify, expected)) return res.status(400).json({ error: 'This box update is invalid' })

  const issuedAt = Number(ts)
  const now = Math.floor(Date.now() / 1000)
  if (issuedAt > now + 120 || issuedAt < now - 20 * 60) {
    return res.status(400).json({ error: 'This box update has expired' })
  }

  const parsed = saveSavedBoxBodySchema.safeParse(body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid box' })
  }

  const saved = await saveSavedBox(siteId, parsed.data)
  return res.json({
    id: saved.item._id,
    name: saved.item.name || 'Custom box',
    lengthCm: saved.item.lengthCm,
    breadthCm: saved.item.breadthCm,
    heightCm: saved.item.heightCm,
  })
})

export default router

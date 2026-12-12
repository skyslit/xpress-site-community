import express from 'express'
import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  IntegrationConnectError,
  buildPluginUrl,
  getIntegrationConnectTarget,
  signIntegrationConnect,
} from '../../services/integration-connect'
import { listShipmentProviders } from '../../services/shipment-providers'
import { listSavedBoxes } from '../../services/store-saved-boxes'
import { toInternalPluginUrl } from '../../lib/plugin-internal-url'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function paramValue(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

router.get('/shipment-providers', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    const shipmentProviders = await listShipmentProviders()
    return res.json({ shipmentProviders })
  } catch (error) {
    console.error('Error fetching shipment providers:', error)
    return res.status(500).json({ error: 'Failed to fetch shipment providers' })
  }
})

router.post('/integrations/shipment/:integrationId/book', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const orderId = typeof req.query.orderId === 'string' ? req.query.orderId : ''
    if (!siteId || !/^[a-f\d]{24}$/i.test(orderId)) {
      return res.status(400).json({ error: 'A valid site and order are required' })
    }

    const order = await getDb().collection('orders').findOne({
      _id: ObjectId.createFromHexString(orderId),
      siteId,
    })
    if (!order) return res.status(404).json({ error: 'Order not found' })
    if (String(order.status ?? '').toLowerCase() !== 'confirmed') {
      return res.status(400).json({ error: 'Order must be confirmed before scheduling pickup' })
    }
    if (order.labelUrl) return res.status(400).json({ error: 'Pickup already scheduled for this order' })

    const items = (Array.isArray(order.items) ? order.items : []).filter((item: any) =>
      item?.isDigital !== true && item?.normalizedProduct?.isDigital !== true,
    )
    if (items.length === 0) return res.status(400).json({ error: 'No physical items to ship' })

    const deliverySettings = await getDb().collection('delivery-settings').findOne({ siteId })
    const pickupPostcode = String(deliverySettings?.storeAddress?.pincode || '').trim()
    if (!pickupPostcode) {
      return res.status(400).json({ error: 'Store pickup pincode is required in delivery settings' })
    }

    const savedBoxes = await listSavedBoxes(siteId)
    const target = await getIntegrationConnectTarget('shipment', paramValue(req.params.integrationId))
    const ts = Math.floor(Date.now() / 1000)
    const verify = signIntegrationConnect('shipments/book', siteId, ts, target.hashSecret)
    const response = await fetch(toInternalPluginUrl(buildPluginUrl(target.baseUrl, 'shipments/book', siteId, ts, verify)), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        status: 'confirmed',
        hasLabel: false,
        pickupPostcode,
        savedBoxes: savedBoxes.items.map((box) => ({
          id: box._id,
          name: box.name || 'Custom box',
          lengthCm: box.lengthCm,
          breadthCm: box.breadthCm,
          heightCm: box.heightCm,
        })),
        xpressOrder: {
          createdAt: order.createdAt,
          items,
          deliveryAddress: order.deliveryAddress,
          customerInfo: order.customerInfo,
          paymentMethod: order.paymentMethod,
          pricing: order.pricing,
          deliveryMeta: order.deliveryMeta,
        },
      }),
    })
    const body = await response.json().catch(() => null) as { url?: string; error?: string } | null
    if (!response.ok || typeof body?.url !== 'string' || !body.url) {
      return res.status(response.status || 502).json({ error: body?.error || 'Failed to open shipment booking' })
    }
    return res.json({ url: body.url })
  } catch (error) {
    if (error instanceof IntegrationConnectError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error starting shipment booking:', error)
    return res.status(500).json({ error: 'Failed to open shipment booking' })
  }
})

export default router

import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  deleteIdIntegration,
  getIdIntegration,
  putGoogleAnalytics,
  putGoogleSearchConsole,
  putGoogleTagManager,
  putMetaPixel,
  putMicrosoftClarity,
  putTawkTo,
  putWhatsAppCloud,
} from '../../services/site-integrations'
import {
  disconnectGoogleMerchant,
  getGoogleMerchantIntegration,
  listGoogleMerchants,
  listGoogleMerchantSyncLogs,
  putGoogleMerchantSync,
} from '../../services/site-integrations/google-merchant'
import {
  disconnectMetaCommerce,
  getMetaCommerceIntegration,
  listMetaBusinesses,
  listMetaCatalogs,
  listMetaSyncLogs,
  putMetaCommerceSync,
} from '../../services/site-integrations/meta-commerce'
import {
  googleAnalyticsBodySchema,
  googleMerchantPutBodySchema,
  googleSearchConsoleBodySchema,
  googleTagManagerBodySchema,
  metaCommercePutBodySchema,
  metaPixelBodySchema,
  microsoftClarityBodySchema,
  siteIdQuerySchema,
  tawkToBodySchema,
  whatsAppCloudBodySchema,
} from '../../services/site-integrations/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

function validationErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

function handleServiceError(res: express.Response, error: unknown, fallback: string) {
  const status = serviceErrorStatus(error)
  if (status === 400 || status === 404 || status === 503) {
    return res.status(status).json({ error: (error as Error).message })
  }
  console.error(fallback, error)
  return res.status(500).json({ error: fallback })
}

function requireSiteId(req: express.Request, res: express.Response): string | null {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    res.status(400).json({ error: 'A valid siteId query parameter is required' })
    return null
  }
  return siteId
}

// --- Google Analytics ---
router.get('/google-analytics', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getIdIntegration(siteId, 'google_analytics')
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/google-analytics', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = googleAnalyticsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putGoogleAnalytics(siteId, bodyResult.data)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to save integration')
  }
})

router.delete('/google-analytics', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await deleteIdIntegration(siteId, 'google_analytics')
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to delete integration')
  }
})

// --- Microsoft Clarity ---
router.get('/microsoft-clarity', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getIdIntegration(siteId, 'microsoft_clarity')
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/microsoft-clarity', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = microsoftClarityBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putMicrosoftClarity(siteId, bodyResult.data.projectId)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to save integration')
  }
})

router.delete('/microsoft-clarity', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await deleteIdIntegration(siteId, 'microsoft_clarity')
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to delete integration')
  }
})

// --- Google Tag Manager ---
router.get('/google-tag-manager', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getIdIntegration(siteId, 'google_tag_manager')
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/google-tag-manager', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = googleTagManagerBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putGoogleTagManager(siteId, bodyResult.data)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to save integration')
  }
})

router.delete('/google-tag-manager', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await deleteIdIntegration(siteId, 'google_tag_manager')
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to delete integration')
  }
})

// --- Meta Pixel ---
router.get('/meta-pixel', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getIdIntegration(siteId, 'meta_pixel')
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/meta-pixel', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = metaPixelBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putMetaPixel(siteId, bodyResult.data)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to save integration')
  }
})

router.delete('/meta-pixel', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await deleteIdIntegration(siteId, 'meta_pixel')
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to delete integration')
  }
})

// --- Google Search Console ---
router.get('/google-search-console', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getIdIntegration(siteId, 'google_search_console')
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/google-search-console', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = googleSearchConsoleBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putGoogleSearchConsole(siteId, bodyResult.data.verificationToken)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to save integration')
  }
})

router.delete('/google-search-console', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await deleteIdIntegration(siteId, 'google_search_console')
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to delete integration')
  }
})

// --- Tawk.to ---
router.get('/tawk-to', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getIdIntegration(siteId, 'tawk_to')
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/tawk-to', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = tawkToBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putTawkTo(siteId, bodyResult.data)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to save integration')
  }
})

router.delete('/tawk-to', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await deleteIdIntegration(siteId, 'tawk_to')
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to delete integration')
  }
})

// --- WhatsApp Cloud API ---
router.get('/whatsapp', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getIdIntegration(siteId, 'whatsapp_cloud')
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/whatsapp', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = whatsAppCloudBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putWhatsAppCloud(siteId, bodyResult.data)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to save integration')
  }
})

router.delete('/whatsapp', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await deleteIdIntegration(siteId, 'whatsapp_cloud')
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to delete integration')
  }
})

// --- Meta Commerce Manager ---
router.get('/meta-commerce-manager', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getMetaCommerceIntegration(siteId)
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/meta-commerce-manager', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = metaCommercePutBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putMetaCommerceSync(siteId, bodyResult.data)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to update sync settings')
  }
})

router.delete('/meta-commerce-manager', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await disconnectMetaCommerce(siteId)
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to disconnect integration')
  }
})

router.get('/meta-commerce-manager/businesses', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const businesses = await listMetaBusinesses(siteId)
    return res.json({ businesses })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch business portfolios')
  }
})

router.get('/meta-commerce-manager/catalogs', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : ''
    if (!businessId) {
      return res.status(400).json({ error: 'businessId is required' })
    }
    const catalogs = await listMetaCatalogs(siteId, businessId)
    return res.json({ catalogs })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch product catalogues')
  }
})

router.get('/meta-commerce-manager/sync-logs', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const logs = await listMetaSyncLogs(siteId)
    return res.json({ logs })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch sync logs')
  }
})

// --- Google Merchant Center ---
router.get('/google-merchant-center', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const integration = await getGoogleMerchantIntegration(siteId)
    return res.json({ integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch integration')
  }
})

router.put('/google-merchant-center', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const bodyResult = googleMerchantPutBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const integration = await putGoogleMerchantSync(siteId, bodyResult.data)
    return res.json({ success: true, integration })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to update sync settings')
  }
})

router.delete('/google-merchant-center', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    await disconnectGoogleMerchant(siteId)
    return res.json({ success: true })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to disconnect integration')
  }
})

router.get('/google-merchant-center/merchants', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const merchants = await listGoogleMerchants(siteId)
    return res.json({ merchants })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch merchant accounts')
  }
})

router.get('/google-merchant-center/sync-logs', requireSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const logs = await listGoogleMerchantSyncLogs(siteId)
    return res.json({ logs })
  } catch (error) {
    return handleServiceError(res, error, 'Failed to fetch sync logs')
  }
})

export default router

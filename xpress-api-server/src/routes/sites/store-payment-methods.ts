import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getPaymentMethods,
  getRazorpayCredentialStatus,
  putPaymentMethods,
  saveRazorpayCredentials,
  saveUpiCredentials,
} from '../../services/store-payment-methods'
import {
  putPaymentMethodsBodySchema,
  razorpayCredentialsBodySchema,
  siteIdQuerySchema,
  upiCredentialsBodySchema,
} from '../../services/store-payment-methods/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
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

router.get('/payment-methods', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const paymentMethods = await getPaymentMethods(siteId)
    return res.json({ paymentMethods })
  } catch (error) {
    console.error('Error fetching payment methods:', error)
    return res.status(500).json({ error: 'Failed to fetch payment methods' })
  }
})

router.put('/payment-methods', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putPaymentMethodsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putPaymentMethods(siteId, bodyResult.data.paymentMethods)

    return res.json({
      success: true,
      message: 'Payment methods updated successfully',
      modifiedCount: result.modifiedCount,
      upsertedId: result.upsertedId,
    })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error updating payment methods:', error)
    return res.status(500).json({ error: 'Failed to update payment methods' })
  }
})

router.post('/razorpay-credentials', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = razorpayCredentialsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    await saveRazorpayCredentials(
      siteId,
      bodyResult.data.keyId,
      bodyResult.data.keySecret,
    )

    return res.json({
      success: true,
      message: 'Razorpay credentials saved and validated successfully',
    })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error saving Razorpay credentials:', error)
    return res.status(500).json({ error: 'Failed to save Razorpay credentials' })
  }
})

router.get('/razorpay-credentials', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const status = await getRazorpayCredentialStatus(siteId)
    return res.json(status)
  } catch (error) {
    console.error('Error fetching Razorpay credentials:', error)
    return res.status(500).json({ error: 'Failed to fetch Razorpay credentials' })
  }
})

router.post('/upi-credentials', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = upiCredentialsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    await saveUpiCredentials(siteId, bodyResult.data.upiId)

    return res.json({
      success: true,
      message: 'UPI credentials saved successfully',
    })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error saving UPI credentials:', error)
    return res.status(500).json({ error: 'Failed to save UPI credentials' })
  }
})

export default router

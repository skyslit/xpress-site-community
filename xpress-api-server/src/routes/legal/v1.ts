import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  acceptPublishedTerms,
  getTermsAcceptanceStatus,
  TermsAcceptError,
} from '../../services/legal-agreements'

const router = express.Router()

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

const acceptTermsSchema = z.object({
  documentId: z.string().trim().min(1, 'documentId is required'),
  deviceType: z.enum(['web', 'app']),
})

function getUserId(req: express.Request) {
  return (req as any).__xpressAccessResult?.tokenPayload?.userId as
    | string
    | undefined
}

function getClientIp(req: express.Request): string | undefined {
  const forwarded = req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim()
  }
  return req.ip || undefined
}

router.get('/terms/status', requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = getUserId(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const data = await getTermsAcceptanceStatus(userId)
    return res.json({ success: true, data })
  } catch (error) {
    console.error('Legal terms status error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

router.post('/terms/accept', requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = getUserId(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const parsed = acceptTermsSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid request',
      })
    }

    const { documentId, deviceType } = parsed.data

    const userAgentHeader = req.headers['user-agent']
    const userAgent =
      typeof userAgentHeader === 'string' ? userAgentHeader : undefined

    const data = await acceptPublishedTerms({
      userId,
      documentId,
      deviceType,
      ip: getClientIp(req),
      userAgent,
    })

    return res.json({ success: true, data })
  } catch (error) {
    if (error instanceof TermsAcceptError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Legal terms accept error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

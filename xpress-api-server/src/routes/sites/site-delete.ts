import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { deleteSiteData } from '../../services/site-deletion'
import {
  softDeleteSite,
  softDeleteSiteBodySchema,
} from '../../services/site-soft-delete'

const router = express.Router()

const requireOwnerSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

/** POST /api/sites/v1/soft-delete?siteId= — soft-delete. Body: { reason, customReason? }. */
router.post('/soft-delete', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : ''
    const parsed = softDeleteSiteBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const jwtUserId = (req as any).__xpressAccessResult?.tokenPayload?.userId as
      | string
      | undefined
    const source = parsed.data.source ?? 'self'

    // System jobs (internal secret, no JWT) omit deletedByUserId
    if (source !== 'system' && !jwtUserId) {
      return res.status(400).json({ error: 'Unauthorized' })
    }

    await softDeleteSite({
      siteId,
      reason: parsed.data.reason,
      customReason: parsed.data.customReason,
      source,
      deletedByUserId: source === 'system' ? null : jwtUserId,
    })
    return res.json({ message: 'Site deleted successfully' })
  } catch (error) {
    console.error('Error soft-deleting site:', error)
    const status = (error as { status?: number })?.status
    return res.status(status === 404 ? 404 : 400).json({
      error: error instanceof Error ? error.message : 'Failed to delete site',
    })
  }
})

/** DELETE /api/sites/v1?siteId= — hard-delete by query siteId. */
router.delete('/', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : ''
    await deleteSiteData(siteId)
    return res.json({ message: 'Site deleted successfully' })
  } catch (error) {
    console.error('Error deleting site:', error)
    return res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to delete site',
    })
  }
})

export default router

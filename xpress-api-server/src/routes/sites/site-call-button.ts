import express from 'express'
import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

const bodySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId is required'),
  enabled: z.boolean(),
})

/** PUT /api/sites/v1/call-button */
router.put('/call-button', requireSiteAccess, async (req, res) => {
  try {
    const parsed = bodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const { siteId, enabled } = parsed.data
    const result = await getDb()
      .collection('sites')
      .updateOne({ _id: new ObjectId(siteId) }, { $set: { callButtonEnabled: enabled } })

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Site not found' })
    }

    return res.json({
      success: true,
      message: enabled
        ? 'Call button enabled successfully'
        : 'Call button disabled successfully',
      callButtonEnabled: enabled,
    })
  } catch (error) {
    console.error('Error updating call button status:', error)
    return res.status(500).json({ error: 'Failed to update call button status' })
  }
})

export default router

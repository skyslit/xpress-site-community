import express from 'express'
import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import getBaseDomain from '../../lib/get-base-domain'
import { sendTemplatedEmail } from '../../lib/send-templated-email'

const router = express.Router()

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

const bodySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid siteId format'),
})

function getAccessContext(req: express.Request) {
  const payload = (req as any).__xpressAccessResult?.tokenPayload
  return {
    userId: payload?.userId as string | undefined,
    email: payload?.email as string | undefined,
  }
}

async function sendWelcomeEmail(siteId: string, toEmail: string) {
  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: ObjectId.createFromHexString(siteId) },
      { projection: { title: 1, companyName: 1, slug: 1 } },
    )

  if (!site) {
    throw Object.assign(new Error('Site not found'), { status: 404 })
  }

  const companyName = (site as any).companyName || (site as any).title || 'Your Store'
  const siteSlug = (site as any).slug || ''
  const baseDomain = getBaseDomain()
  const siteUrl = siteSlug && baseDomain ? `https://${siteSlug}.${baseDomain}` : ''
  const siteDisplayUrl = siteSlug && baseDomain ? `${siteSlug}.${baseDomain}` : ''

  const userName = toEmail.split('@')[0] || 'there'
  const displayName = userName.charAt(0).toUpperCase() + userName.slice(1).toLowerCase()

  const subject = `Welcome to Xpress Sites – ${companyName} is ready!`
  return sendTemplatedEmail(
    'welcome',
    {
      userName: displayName,
      companyName,
      siteUrl: siteUrl || 'your store',
      siteDisplayUrl: siteDisplayUrl || 'your store',
    },
    toEmail,
    subject,
    undefined,
    undefined,
    false,
    siteId,
  )
}

/** POST /api/sites/v1/welcome-email */
router.post('/welcome-email', requireAuthenticatedUser, async (req, res) => {
  try {
    const { userId, email: userEmail } = getAccessContext(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }
    if (!userEmail) {
      return res.status(400).json({ error: 'User email not found' })
    }

    const parsed = bodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'siteId is required',
      })
    }

    const { siteId } = parsed.data
    const site = await getDb()
      .collection('sites')
      .findOne(
        { _id: ObjectId.createFromHexString(siteId) },
        { projection: { access: 1 } },
      )

    if (!site) {
      return res.status(404).json({ error: 'Site not found' })
    }

    const access = (site as any).access || []
    const hasAccess = access.some(
      (a: any) => a.userId === userId || a.email === userEmail,
    )
    if (!hasAccess) {
      return res.status(403).json({ error: 'Forbidden' })
    }

    await sendWelcomeEmail(siteId, userEmail)
    return res.json({ success: true, message: 'Welcome email sent' })
  } catch (error: any) {
    if (error?.status === 404) {
      return res.status(404).json({ error: 'Site not found' })
    }
    console.error('Error sending welcome email:', error)
    return res.status(500).json({ error: 'Failed to send welcome email' })
  }
})

export default router

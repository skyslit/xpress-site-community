import express from 'express'
import { ObjectId } from 'mongodb'
import moment from 'moment'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'

const router = express.Router()

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

function getUserId(req: express.Request) {
  return (req as any).__xpressAccessResult?.tokenPayload?.userId as string | undefined
}

const deviceTokenBodySchema = z.object({
  token: z.string().min(1, 'Device token is required'),
  platform: z.string().optional(),
})

/** POST /api/auth/v1/device-token */
router.post('/device-token', requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = getUserId(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const parsed = deviceTokenBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Device token is required',
      })
    }

    const { token, platform } = parsed.data
    const now = moment.utc().toDate()

    await getDb().collection('device_tokens').updateOne(
      { token },
      {
        $set: {
          userId: String(userId),
          token,
          platform: platform || 'unknown',
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      { upsert: true },
    )

    return res.json({ success: true, message: 'Device token saved' })
  } catch (error) {
    console.error('Device token error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

const COOLDOWN_DAYS_SHOWN = 60
const COOLDOWN_DAYS_YES = 365
const COOLDOWN_DAYS_NO = 60

const nextReviewBodySchema = z
  .object({
    event: z.enum(['shown', 'response']),
    useful: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.event === 'response' && typeof value.useful !== 'boolean') {
      ctx.addIssue({
        code: 'custom',
        message: 'useful (boolean) is required for response event',
        path: ['useful'],
      })
    }
  })

/** POST /api/auth/v1/next-review-prompt */
router.post('/next-review-prompt', requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = getUserId(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const parsed = nextReviewBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'event must be "shown" or "response"',
      })
    }

    const { event, useful } = parsed.data
    const cooldownDays =
      event === 'shown' ? COOLDOWN_DAYS_SHOWN : useful ? COOLDOWN_DAYS_YES : COOLDOWN_DAYS_NO

    const now = moment.utc().toDate()
    const nextReviewPromptOn = moment.utc().add(cooldownDays, 'days').toDate()
    const db = getDb()

    const result = await db.collection('users').updateOne(
      { _id: new ObjectId(userId) },
      {
        $set: {
          nextReviewPromptOn,
          updatedAt: now,
        },
      },
    )

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'User not found' })
    }

    if (event === 'response') {
      await db.collection('app_review_prompts').insertOne({
        userId: String(userId),
        useful,
        cooldownDays,
        nextReviewPromptOn,
        createdAt: now,
      })
    }

    return res.json({
      success: true,
      event,
      useful: useful ?? null,
      cooldownDays,
      nextReviewPromptOn: nextReviewPromptOn.toISOString(),
    })
  } catch (error) {
    console.error('Next review prompt error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

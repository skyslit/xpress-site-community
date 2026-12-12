import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getLastUserChecked,
  listNotifications,
  markLastUserChecked,
} from '../../services/notifications'
import {
  lastUserCheckedQuerySchema,
  listNotificationsQuerySchema,
} from '../../services/notifications/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: [] },
])

function querySiteId(req: express.Request) {
  return typeof req.query.siteId === 'string' ? req.query.siteId : ''
}

function getUserId(req: express.Request) {
  return (req as any).__xpressAccessResult?.tokenPayload?.userId as string | undefined
}

router.get('/', requireSiteAccess, async (req, res) => {
  try {
    const parsed = listNotificationsQuerySchema.safeParse({
      siteId: querySiteId(req),
      page: typeof req.query.page === 'string' ? req.query.page : undefined,
      limit: typeof req.query.limit === 'string' ? req.query.limit : undefined,
    })

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'A valid siteId query parameter is required',
      })
    }

    return res.json(await listNotifications(parsed.data))
  } catch (error) {
    console.error('Error fetching notifications:', error)
    return res.status(500).json({ error: 'Failed to fetch notifications' })
  }
})

async function handleLastUserChecked(
  req: express.Request,
  res: express.Response,
  action: 'get' | 'mark',
) {
  const userId = getUserId(req)
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const parsed = lastUserCheckedQuerySchema.safeParse({ siteId: querySiteId(req) })
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'A valid siteId query parameter is required',
    })
  }

  const result =
    action === 'get'
      ? await getLastUserChecked({ ...parsed.data, userId })
      : await markLastUserChecked({ ...parsed.data, userId })

  return res.json(result)
}

router.get('/last-user-checked', requireSiteAccess, async (req, res) => {
  try {
    return await handleLastUserChecked(req, res, 'get')
  } catch (error) {
    console.error('Error fetching last user checked:', error)
    return res.status(500).json({ error: 'Failed to fetch last user checked' })
  }
})

router.post('/last-user-checked', requireSiteAccess, async (req, res) => {
  try {
    return await handleLastUserChecked(req, res, 'mark')
  } catch (error) {
    console.error('Error marking notifications as checked:', error)
    return res.status(500).json({ error: 'Failed to mark notifications as checked' })
  }
})

export default router

import express from 'express'
import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { siteIdQuerySchema } from '../../lib/site-id-query'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['orders'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

/** GET /api/sites/v1/leads?siteId= */
router.get('/leads', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const db = getDb()
    const [chats, chatCount, estimatesCount, callbackRequestsCount] = await Promise.all([
      db
        .collection('chat_threads')
        .find({ siteId }, { projection: { messages: 0 } })
        .toArray(),
      db.collection('chat_threads').countDocuments({ siteId }),
      db.collection('estimates').countDocuments({ siteId }),
      db.collection('callback_requests').countDocuments({ siteId }),
    ])

    return res.json({
      chats,
      counts: {
        chatCount,
        estimatesCount,
        callbackRequestsCount,
      },
    })
  } catch (error) {
    console.error('Error fetching leads data:', error)
    return res.status(500).json({ error: 'Failed to fetch leads data' })
  }
})

/** GET /api/sites/v1/leads/:chatId?siteId= */
router.get('/leads/:chatId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const chatId = req.params.chatId
    if (!chatId || !ObjectId.isValid(chatId)) {
      return res.status(400).json({ error: 'chatId is required' })
    }

    const db = getDb()
    const [chatDetails, callbackRequests, estimates] = await Promise.all([
      db.collection('chat_threads').findOne({ _id: new ObjectId(chatId), siteId }),
      db.collection('callback_requests').find({ threadId: chatId, siteId }).toArray(),
      db.collection('estimates').find({ threadId: chatId, siteId }).toArray(),
    ])

    if (!chatDetails) {
      return res.status(404).json({ error: 'Chat not found' })
    }

    return res.json({
      chat: chatDetails,
      callbackRequests,
      estimates,
    })
  } catch (error) {
    console.error('Error fetching chat details:', error)
    return res.status(500).json({ error: 'Failed to fetch chat details' })
  }
})

export default router

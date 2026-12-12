import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  getAuditLogFilters,
  listAuditLogs,
  listAuditLogsQuerySchema,
  listResourceActivity,
  listResourceActivityQuerySchema,
  RESOURCE_ACTIVITY_ROLES,
} from '../../services/audit-logs'

const router = express.Router()

// The log covers every change on the site, including team and API key changes: owners only.
const requireOwnerSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

function requireSiteId(req: express.Request, res: express.Response): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  if (!parsed.success) {
    res.status(400).json({ error: 'A valid siteId query parameter is required' })
    return null
  }
  return parsed.data.siteId
}

/** GET /api/sites/v1/audit-logs?siteId=&page=&limit=&resourceType=&resourceId=&action=&actorType=&actorId=&from=&to= */
router.get('/audit-logs', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const { siteId: _siteId, ...rest } = req.query
    const parsed = listAuditLogsQuerySchema.safeParse(rest)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const field = issue?.path.join('.')
      return res.status(400).json({ error: field ? `${field}: ${issue.message}` : 'Invalid request' })
    }
    return res.json(await listAuditLogs(siteId, parsed.data))
  } catch (error) {
    console.error('Failed to load audit logs', error)
    return res.status(500).json({ error: 'Failed to load audit logs' })
  }
})

/** GET /api/sites/v1/audit-logs/filters?siteId= — options for the filter dropdowns. */
router.get('/audit-logs/filters', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    return res.json(await getAuditLogFilters(siteId))
  } catch (error) {
    console.error('Failed to load audit log filters', error)
    return res.status(500).json({ error: 'Failed to load audit log filters' })
  }
})

// One order's or product's history is shown on its page, to anyone who can manage that kind of item.
const requireResourceRole = Object.fromEntries(
  Object.entries(RESOURCE_ACTIVITY_ROLES).map(([type, role]) => [
    type,
    xpressSecurity.acl.expressAuthMiddleware([{ urlPath: '*', access: 'authorized', requiredRoles: [role] }]),
  ]),
) as Record<string, express.RequestHandler>

/** GET /api/sites/v1/audit-logs/resource?siteId=&resourceType=order|product&resourceId=&limit=&cursor= */
router.get(
  '/audit-logs/resource',
  (req, res, next) => {
    const middleware = requireResourceRole[String(req.query.resourceType)]
    if (!middleware) {
      return res.status(400).json({ error: `resourceType must be one of: ${Object.keys(RESOURCE_ACTIVITY_ROLES).join(', ')}` })
    }
    return middleware(req, res, next)
  },
  async (req, res) => {
    try {
      const siteId = requireSiteId(req, res)
      if (!siteId) return
      const { siteId: _siteId, ...rest } = req.query
      const parsed = listResourceActivityQuerySchema.safeParse(rest)
      if (!parsed.success) {
        const issue = parsed.error.issues[0]
        const field = issue?.path.join('.')
        return res.status(400).json({ error: field ? `${field}: ${issue.message}` : 'Invalid request' })
      }
      return res.json(await listResourceActivity(siteId, parsed.data))
    } catch (error) {
      console.error('Failed to load activity', error)
      return res.status(500).json({ error: 'Failed to load activity' })
    }
  },
)

export default router

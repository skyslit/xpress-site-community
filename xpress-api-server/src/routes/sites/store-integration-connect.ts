import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  IntegrationConnectError,
  buildConnectRedirect,
  fetchIntegrationConnection,
  getIntegrationConnectTarget,
  signIntegrationConnect,
} from '../../services/integration-connect'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function paramValue(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

router.get(
  '/integrations/:integrationType/:integrationId/connect',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const target = await getIntegrationConnectTarget(
        paramValue(req.params.integrationType),
        paramValue(req.params.integrationId),
      )
      const ts = Math.floor(Date.now() / 1000)
      const verify = signIntegrationConnect('connect', siteId, ts, target.hashSecret)
      return res.json({
        url: buildConnectRedirect(target.baseUrl, siteId, ts, verify),
      })
    } catch (error) {
      if (error instanceof IntegrationConnectError) {
        return res.status(error.status).json({ error: error.message })
      }
      console.error('Error starting integration connect:', error)
      return res.status(500).json({ error: 'Failed to start integration connect' })
    }
  },
)

async function proxyConnection(
  req: express.Request,
  res: express.Response,
  action: 'status' | 'disconnect',
) {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const target = await getIntegrationConnectTarget(
      paramValue(req.params.integrationType),
      paramValue(req.params.integrationId),
    )
    const connection = await fetchIntegrationConnection(target, siteId, action)
    return res.json(connection)
  } catch (error) {
    if (error instanceof IntegrationConnectError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error(`Error during integration ${action}:`, error)
    return res.status(500).json({ error: `Failed to ${action} integration` })
  }
}

router.get(
  '/integrations/:integrationType/:integrationId/status',
  requireSiteAccess,
  (req, res) => {
    return proxyConnection(req, res, 'status')
  },
)

router.post(
  '/integrations/:integrationType/:integrationId/disconnect',
  requireSiteAccess,
  (req, res) => {
    return proxyConnection(req, res, 'disconnect')
  },
)

export default router

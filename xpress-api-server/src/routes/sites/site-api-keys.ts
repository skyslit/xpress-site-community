import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import { createApiKey, listApiKeys, revokeApiKey } from '../../services/site-api-keys'
import {
  apiKeyIdParamsSchema,
  createApiKeyBodySchema,
} from '../../services/site-api-keys/schemas'

const router = express.Router()

// Keys act on the whole site, so only owners may see or manage them.
const requireOwnerSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

function validationErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function getAccessContext(req: express.Request) {
  const payload = (req as any).__xpressAccessResult?.tokenPayload
  return {
    userId: payload?.userId as string | undefined,
    email: (payload?.email as string | undefined) ?? null,
  }
}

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

function handleError(error: unknown, res: express.Response, fallback: string) {
  const status =
    error && typeof error === 'object' && 'status' in error && typeof error.status === 'number'
      ? error.status
      : 500
  if (status !== 500 && error instanceof Error) {
    return res.status(status).json({ error: error.message })
  }
  console.error(fallback, error)
  return res.status(500).json({ error: fallback })
}

/** GET /api/sites/v1/api-keys?siteId= */
router.get('/api-keys', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return
    const apiKeys = await listApiKeys(siteId)
    return res.json({ apiKeys })
  } catch (error) {
    return handleError(error, res, 'Failed to load API keys')
  }
})

/** POST /api/sites/v1/api-keys?siteId= — the response carries the secret; it is never shown again. */
router.post('/api-keys', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const parsed = createApiKeyBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const { userId, email } = getAccessContext(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const result = await createApiKey({ siteId, body: parsed.data, userId, email })
    res.set('Cache-Control', 'no-store')
    return res.status(201).json(result)
  } catch (error) {
    return handleError(error, res, 'Failed to create API key')
  }
})

/** DELETE /api/sites/v1/api-keys/:id?siteId= */
router.delete('/api-keys/:id', requireOwnerSiteAccess, async (req, res) => {
  try {
    const siteId = requireSiteId(req, res)
    if (!siteId) return

    const parsed = apiKeyIdParamsSchema.safeParse(req.params)
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const { userId } = getAccessContext(req)
    await revokeApiKey({ siteId, keyId: parsed.data.id, userId: userId ?? '' })
    return res.status(204).end()
  } catch (error) {
    return handleError(error, res, 'Failed to revoke API key')
  }
})

export default router

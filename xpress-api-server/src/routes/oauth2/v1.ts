import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { escapeHtml } from '../../lib/escape-html'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  approveBodySchema,
  approveRequest,
  AuthorizeError,
  denyRequest,
  disconnectSite,
  exchangeToken,
  getConsentRequest,
  listSiteConnections,
  OAuthError,
  registerClient,
  revokeToken,
  startAuthorization,
} from '../../services/oauth'

/**
 * OAuth 2.1 authorization server for connected apps (cloud only; see services/oauth/config.ts).
 * Mounted at /api/oauth2/v1. The metadata document is served by ./well-known.ts.
 */
const router = express.Router()

// Token and revocation requests are form-encoded (RFC 6749); JSON is accepted as well.
router.use(express.urlencoded({ extended: false, limit: '20kb' }))

function sendOAuthError(res: express.Response, error: unknown) {
  if (error instanceof OAuthError) {
    return res.status(error.status).json({ error: error.error, error_description: error.message })
  }
  console.error('OAuth error', error)
  return res.status(500).json({ error: 'server_error', error_description: 'Something went wrong' })
}

/** The dashboard's error shape, `{ error: <message> }`, for the consent and connection routes. */
function sendDashboardError(res: express.Response, error: unknown) {
  if (error instanceof OAuthError) {
    return res.status(error.status).json({ error: error.message, code: error.error })
  }
  console.error('OAuth dashboard route failed', error)
  return res.status(500).json({ error: 'Something went wrong' })
}

function noStore(res: express.Response) {
  res.set('Cache-Control', 'no-store')
  res.set('Pragma', 'no-cache')
}

const bodyOf = (req: express.Request): Record<string, unknown> =>
  req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}

// ---- Registration: open, as MCP clients register themselves; limited per address ----

const REGISTRATIONS_PER_HOUR = 20
const registrations = new Map<string, { count: number; resetAt: number }>()

function registrationAllowed(ip: string): boolean {
  const now = Date.now()
  if (registrations.size > 50_000) {
    for (const [key, entry] of registrations) if (entry.resetAt <= now) registrations.delete(key)
  }
  const entry = registrations.get(ip)
  if (!entry || entry.resetAt <= now) {
    registrations.set(ip, { count: 1, resetAt: now + 60 * 60 * 1000 })
    return true
  }
  entry.count += 1
  return entry.count <= REGISTRATIONS_PER_HOUR
}

function clientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for']
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
  return first || req.socket.remoteAddress || 'unknown'
}

router.post('/register', async (req, res) => {
  noStore(res)
  if (!registrationAllowed(clientIp(req))) {
    return res.status(429).json({ error: 'too_many_requests', error_description: 'Too many registrations. Try again later.' })
  }
  try {
    return res.status(201).json(await registerClient(req.body))
  } catch (error) {
    return sendOAuthError(res, error)
  }
})

// ---- Authorization ----

function errorPage(message: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Can't connect to Xpress</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;color:#1f2937}h1{font-size:1.25rem}p{line-height:1.5;color:#4b5563}</style>
</head><body><h1>Can't connect this app to Xpress</h1><p>${escapeHtml(message)}</p></body></html>`
}

router.get('/authorize', async (req, res) => {
  noStore(res)
  const clientId = typeof req.query.client_id === 'string' ? req.query.client_id.slice(0, 12) : null
  try {
    const consentUrl = await startAuthorization(req.query as Record<string, unknown>)
    console.log('OAuth authorize: sent to consent', { clientId })
    return res.redirect(302, consentUrl)
  } catch (error) {
    if (error instanceof AuthorizeError) {
      console.warn('OAuth authorize refused', {
        clientId,
        reason: error.message,
        redirectUri: req.query.redirect_uri,
        responseType: req.query.response_type,
        codeChallengeMethod: req.query.code_challenge_method,
        scope: req.query.scope,
      })
      if (error.redirectTo) return res.redirect(302, error.redirectTo)
      return res.status(400).type('html').send(errorPage(error.message))
    }
    console.error('OAuth authorize failed', error)
    return res.status(500).type('html').send(errorPage('Something went wrong. Try again in a moment.'))
  }
})

router.post('/token', async (req, res) => {
  noStore(res)
  try {
    return res.json(await exchangeToken(bodyOf(req)))
  } catch (error) {
    return sendOAuthError(res, error)
  }
})

router.post('/revoke', async (req, res) => {
  noStore(res)
  try {
    await revokeToken(bodyOf(req))
    return res.status(200).end()
  } catch (error) {
    return sendOAuthError(res, error)
  }
})

// ---- Consent: the dashboard calls these for the signed-in merchant ----

// Dashboard sessions only: a connected app's own token can never approve a request.
const requireSignedIn = xpressSecurity.acl.expressAuthMiddleware([{ urlPath: '*', access: 'authenticated' }])

function signedInUser(req: express.Request) {
  const payload = (req as any).__xpressAccessResult?.tokenPayload
  return { userId: String(payload?.userId ?? ''), email: (payload?.email as string | undefined) ?? null }
}

router.get('/requests/:requestId', requireSignedIn, async (req, res) => {
  noStore(res)
  try {
    return res.json(await getConsentRequest(String(req.params.requestId), signedInUser(req).userId))
  } catch (error) {
    return sendDashboardError(res, error)
  }
})

router.post('/requests/:requestId/approve', requireSignedIn, async (req, res) => {
  noStore(res)
  const parsed = approveBodySchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' })
  }
  try {
    return res.json(await approveRequest(String(req.params.requestId), signedInUser(req), parsed.data.siteIds))
  } catch (error) {
    return sendDashboardError(res, error)
  }
})

router.post('/requests/:requestId/deny', requireSignedIn, async (req, res) => {
  noStore(res)
  try {
    return res.json(await denyRequest(String(req.params.requestId), signedInUser(req).userId))
  } catch (error) {
    return sendDashboardError(res, error)
  }
})

// ---- Connected apps on a site: owners only, like API keys ----

const requireSiteOwner = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

function siteIdOf(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({ siteId: req.query.siteId })
  return parsed.success ? parsed.data.siteId : null
}

router.get('/connections', requireSiteOwner, async (req, res) => {
  const siteId = siteIdOf(req)
  if (!siteId) return res.status(400).json({ error: 'A valid siteId is required' })
  try {
    return res.json({ connections: await listSiteConnections(siteId) })
  } catch (error) {
    return sendDashboardError(res, error)
  }
})

router.delete('/connections/:connectionId', requireSiteOwner, async (req, res) => {
  const siteId = siteIdOf(req)
  if (!siteId) return res.status(400).json({ error: 'A valid siteId is required' })
  try {
    await disconnectSite(siteId, String(req.params.connectionId), signedInUser(req).userId)
    return res.json({ success: true })
  } catch (error) {
    return sendDashboardError(res, error)
  }
})

export default router

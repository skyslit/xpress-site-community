import crypto from 'node:crypto'
import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { listPublicSites, permissionsFromRoles } from '../public-api/sites'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AUTHORIZATION_CODE_TTL_SECONDS,
  AUTHORIZATION_REQUEST_TTL_SECONDS,
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_CLIENT_COLLECTION,
  OAUTH_CLIENT_ID_PREFIX,
  OAUTH_CODE_COLLECTION,
  OAUTH_CODE_PREFIX,
  OAUTH_GRANT_COLLECTION,
  OAUTH_REFRESH_TOKEN_PREFIX,
  OAUTH_REQUEST_COLLECTION,
  OAUTH_SCOPES,
  OAUTH_TOKEN_COLLECTION,
  REFRESH_TOKEN_TTL_SECONDS,
  oauthConsentUrl,
  oauthIssuer,
  type OAuthScope,
} from './config'

/** An error in RFC 6749 form: `{ error, error_description }`. */
export class OAuthError extends Error {
  status: number
  error: string

  constructor(status: number, error: string, description: string) {
    super(description)
    this.status = status
    this.error = error
  }
}

/**
 * An /authorize failure. With `redirectTo` the client is sent back with the error, as RFC 6749
 * asks; without it (unknown client or redirect URI) the browser must not be redirected, so the
 * error is shown instead.
 */
export class AuthorizeError extends Error {
  redirectTo: string | null

  constructor(message: string, redirectTo: string | null = null) {
    super(message)
    this.redirectTo = redirectTo
  }
}

type ClientDoc = {
  _id: ObjectId
  clientId: string
  clientName: string
  redirectUris: string[]
  clientUri: string | null
  logoUri: string | null
  createdAt: Date
}

type RequestDoc = {
  _id: string
  clientId: string
  redirectUri: string
  state: string | null
  codeChallenge: string
  scopes: OAuthScope[]
  resource: string | null
  status: 'pending' | 'approved' | 'denied'
  userId: string | null
  createdAt: Date
  expiresAt: Date
}

type GrantDoc = {
  _id: ObjectId
  userId: string
  userEmail: string | null
  clientId: string
  clientName: string
  redirectHost: string
  siteIds: string[]
  scopes: OAuthScope[]
  resource: string | null
  createdAt: Date
  lastUsedAt: Date | null
  revokedAt: Date | null
  revokedByUserId: string | null
}

type CodeDoc = {
  _id: ObjectId
  codeHash: string
  grantId: ObjectId
  clientId: string
  redirectUri: string
  codeChallenge: string
  resource: string | null
  createdAt: Date
  expiresAt: Date
  usedAt: Date | null
}

type TokenDoc = {
  _id: ObjectId
  tokenHash: string
  type: 'access' | 'refresh'
  grantId: ObjectId
  clientId: string
  createdAt: Date
  expiresAt: Date
  revokedAt: Date | null
  /** Why it stopped working. A rotated refresh token that comes back means it was stolen. */
  revokedReason: 'rotated' | 'revoked' | 'replay' | null
}

const clients = () => getDb().collection<ClientDoc>(OAUTH_CLIENT_COLLECTION)
const requests = () => getDb().collection<RequestDoc>(OAUTH_REQUEST_COLLECTION)
const grants = () => getDb().collection<GrantDoc>(OAUTH_GRANT_COLLECTION)
const codes = () => getDb().collection<CodeDoc>(OAUTH_CODE_COLLECTION)
const tokens = () => getDb().collection<TokenDoc>(OAUTH_TOKEN_COLLECTION)

let indexesReady: Promise<unknown> | null = null
export function ensureOAuthIndexes(): Promise<unknown> {
  if (!indexesReady) {
    const ttl = { expireAfterSeconds: 0 }
    indexesReady = Promise.all([
      clients().createIndex({ clientId: 1 }, { unique: true }),
      requests().createIndex({ expiresAt: 1 }, ttl),
      codes().createIndex({ codeHash: 1 }, { unique: true }),
      codes().createIndex({ expiresAt: 1 }, ttl),
      tokens().createIndex({ tokenHash: 1 }, { unique: true }),
      tokens().createIndex({ grantId: 1 }),
      tokens().createIndex({ expiresAt: 1 }, ttl),
      grants().createIndex({ siteIds: 1, revokedAt: 1 }),
      grants().createIndex({ userId: 1, clientId: 1, revokedAt: 1 }),
    ]).catch((error) => {
      indexesReady = null
      throw error
    })
  }
  return indexesReady
}

const randomToken = (prefix: string) => `${prefix}${crypto.randomBytes(32).toString('base64url')}`
const hash = (value: string) => crypto.createHash('sha256').update(value, 'utf8').digest('hex')
const secondsFromNow = (seconds: number) => new Date(Date.now() + seconds * 1000)

// ---- Redirect URIs ----

const BLOCKED_SCHEMES = new Set(['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:', 'ftp:', 'ws:', 'wss:'])
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

function isLoopback(url: URL) {
  return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname)
}

/** HTTPS anywhere, HTTP on loopback only, or an app's own scheme (RFC 8252); never a fragment. */
function redirectUriProblem(value: string): string | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return `"${value}" is not a valid URL`
  }
  if (url.hash || value.includes('#')) return 'Redirect URIs must not contain a fragment'
  if (BLOCKED_SCHEMES.has(url.protocol)) return `The ${url.protocol} scheme is not allowed`
  if (url.protocol === 'http:' && !isLoopback(url)) return 'HTTP redirect URIs are allowed for localhost only'
  return null
}

/** Exact match, except that a loopback redirect may use any port (RFC 8252 section 7.3). */
function redirectUriRegistered(registered: string[], given: string): boolean {
  if (registered.includes(given)) return true
  let url: URL
  try {
    url = new URL(given)
  } catch {
    return false
  }
  if (!isLoopback(url)) return false
  return registered.some((entry) => {
    try {
      const candidate = new URL(entry)
      return (
        isLoopback(candidate) &&
        candidate.hostname === url.hostname &&
        candidate.pathname === url.pathname &&
        candidate.search === url.search
      )
    } catch {
      return false
    }
  })
}

function redirectHostOf(redirectUri: string): string {
  try {
    const url = new URL(redirectUri)
    return url.host || `${url.protocol}//`
  } catch {
    return redirectUri
  }
}

function withParams(redirectUri: string, params: Record<string, string | null | undefined>): string {
  const url = new URL(redirectUri)
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) url.searchParams.set(key, value)
  }
  return url.toString()
}

// ---- Dynamic client registration (RFC 7591) ----

const registrationSchema = z.object({
  redirect_uris: z.array(z.string().max(2000)).min(1).max(10),
  client_name: z.string().trim().max(100).optional(),
  client_uri: z.string().max(2000).optional(),
  logo_uri: z.string().max(2000).optional(),
  grant_types: z.array(z.string()).optional(),
  response_types: z.array(z.string()).optional(),
  token_endpoint_auth_method: z.string().optional(),
  scope: z.string().optional(),
})

function httpsUrlOrNull(value: string | undefined): string | null {
  if (!value) return null
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

export async function registerClient(body: unknown) {
  const parsed = registrationSchema.safeParse(body)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new OAuthError(400, 'invalid_client_metadata', `${issue?.path.join('.') || 'body'}: ${issue?.message}`)
  }
  const input = parsed.data
  for (const uri of input.redirect_uris) {
    const problem = redirectUriProblem(uri)
    if (problem) throw new OAuthError(400, 'invalid_redirect_uri', problem)
  }
  if (input.grant_types && !input.grant_types.includes('authorization_code')) {
    throw new OAuthError(400, 'invalid_client_metadata', 'grant_types must include authorization_code')
  }
  if (input.response_types && !input.response_types.every((type) => type === 'code')) {
    throw new OAuthError(400, 'invalid_client_metadata', 'Only the code response type is supported')
  }

  await ensureOAuthIndexes()
  const doc: ClientDoc = {
    _id: new ObjectId(),
    clientId: randomToken(OAUTH_CLIENT_ID_PREFIX),
    clientName: input.client_name || 'Unnamed app',
    redirectUris: input.redirect_uris,
    clientUri: httpsUrlOrNull(input.client_uri),
    logoUri: httpsUrlOrNull(input.logo_uri),
    createdAt: new Date(),
  }
  await clients().insertOne(doc)

  // Every client is public and proves itself with PKCE, so no secret is issued whatever was asked.
  return {
    client_id: doc.clientId,
    client_id_issued_at: Math.floor(doc.createdAt.getTime() / 1000),
    client_name: doc.clientName,
    redirect_uris: doc.redirectUris,
    ...(doc.clientUri ? { client_uri: doc.clientUri } : {}),
    ...(doc.logoUri ? { logo_uri: doc.logoUri } : {}),
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    scope: OAUTH_SCOPES.join(' '),
  }
}

// ---- Authorization request ----

function parseScopes(value: unknown): OAuthScope[] | null {
  if (value === undefined || value === null || String(value).trim() === '') return [...OAUTH_SCOPES]
  const asked = String(value).split(/\s+/).filter(Boolean)
  const known = OAUTH_SCOPES.filter((scope) => asked.includes(scope))
  return known.length > 0 ? known : null
}

const single = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null

/**
 * Checks an /authorize request and saves it for the consent page. Returns where to send the
 * browser: the dashboard's consent page.
 */
export async function startAuthorization(query: Record<string, unknown>): Promise<string> {
  const clientId = single(query.client_id)
  if (!clientId) throw new AuthorizeError('client_id is missing')
  const client = await clients().findOne({ clientId })
  if (!client) throw new AuthorizeError('This app is not registered with Xpress. Reconnect it from the app.')

  let redirectUri = single(query.redirect_uri)
  if (!redirectUri && client.redirectUris.length === 1) redirectUri = client.redirectUris[0]
  if (!redirectUri || !redirectUriRegistered(client.redirectUris, redirectUri)) {
    throw new AuthorizeError('The redirect URI does not match the one this app registered.')
  }

  const state = single(query.state)
  const fail = (error: string, description: string) =>
    new AuthorizeError(description, withParams(redirectUri, { error, error_description: description, state, iss: oauthIssuer() }))

  if (query.response_type !== 'code') throw fail('unsupported_response_type', 'Only response_type=code is supported')
  const codeChallenge = single(query.code_challenge)
  if (!codeChallenge || !/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) {
    throw fail('invalid_request', 'A PKCE code_challenge is required')
  }
  if ((query.code_challenge_method ?? 'plain') !== 'S256') {
    throw fail('invalid_request', 'code_challenge_method must be S256')
  }
  const scopes = parseScopes(query.scope)
  if (!scopes) throw fail('invalid_scope', `Supported scopes: ${OAUTH_SCOPES.join(', ')}`)

  await ensureOAuthIndexes()
  const requestId = crypto.randomBytes(24).toString('base64url')
  await requests().insertOne({
    _id: requestId,
    clientId,
    redirectUri,
    state,
    codeChallenge,
    scopes,
    resource: single(query.resource),
    status: 'pending',
    userId: null,
    createdAt: new Date(),
    expiresAt: secondsFromNow(AUTHORIZATION_REQUEST_TTL_SECONDS),
  })

  return withParams(oauthConsentUrl(), { request: requestId })
}

// ---- Consent (called by the dashboard for the signed-in merchant) ----

async function pendingRequest(requestId: string) {
  const request = await requests().findOne({ _id: requestId, status: 'pending', expiresAt: { $gt: new Date() } })
  if (!request) {
    throw new OAuthError(404, 'not_found', 'This connection request has expired or was already answered. Start again from the app.')
  }
  const client = await clients().findOne({ clientId: request.clientId })
  if (!client) throw new OAuthError(404, 'not_found', 'The app asking for access is no longer registered.')
  return { request, client }
}

/** The user's sites this request could be given, with what it could do on each. */
async function eligibleSites(userId: string, scopes: OAuthScope[]) {
  const accesses: Array<{ siteId: string; roles?: string[] }> = await xpressSecurity.acl.getSiteAccesses(userId)
  const { data } = await listPublicSites(
    accesses.map((access) => ({
      siteId: access.siteId,
      permissions: permissionsFromRoles(access.roles ?? []).filter((permission) => scopes.includes(permission)),
    })),
  )
  return data
}

export async function getConsentRequest(requestId: string, userId: string) {
  const { request, client } = await pendingRequest(requestId)
  return {
    request: {
      id: request._id,
      scopes: request.scopes,
      expiresAt: request.expiresAt.toISOString(),
      client: {
        name: client.clientName,
        uri: client.clientUri,
        logoUri: client.logoUri,
        redirectHost: redirectHostOf(request.redirectUri),
      },
    },
    sites: await eligibleSites(userId, request.scopes),
  }
}

export const approveBodySchema = z.object({
  siteIds: z.array(z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid site id')).min(1, 'Choose at least one store').max(200),
})

export async function approveRequest(requestId: string, user: { userId: string; email: string | null }, siteIds: string[]) {
  const { request, client } = await pendingRequest(requestId)
  const eligible = new Set((await eligibleSites(user.userId, request.scopes)).map((site) => site.id))
  const chosen = [...new Set(siteIds)]
  const notAllowed = chosen.find((siteId) => !eligible.has(siteId))
  if (notAllowed) throw new OAuthError(403, 'access_denied', `You can't give this app access to site '${notAllowed}'.`)

  // Claim the request first, so a double submit can't mint two codes.
  const claimed = await requests().findOneAndUpdate(
    { _id: requestId, status: 'pending', expiresAt: { $gt: new Date() } },
    { $set: { status: 'approved', userId: user.userId } },
  )
  if (!claimed) throw new OAuthError(409, 'conflict', 'This connection request was already answered.')

  const now = new Date()
  // Connecting the same app again replaces the earlier connection rather than adding another.
  const previous = await grants()
    .find({ userId: user.userId, clientId: client.clientId, revokedAt: null }, { projection: { _id: 1 } })
    .toArray()
  if (previous.length > 0) await revokeGrants(previous.map((grant) => grant._id), user.userId)

  const grant: GrantDoc = {
    _id: new ObjectId(),
    userId: user.userId,
    userEmail: user.email,
    clientId: client.clientId,
    clientName: client.clientName,
    redirectHost: redirectHostOf(request.redirectUri),
    siteIds: chosen,
    scopes: request.scopes,
    resource: request.resource,
    createdAt: now,
    lastUsedAt: null,
    revokedAt: null,
    revokedByUserId: null,
  }
  await grants().insertOne(grant)

  const code = randomToken(OAUTH_CODE_PREFIX)
  await codes().insertOne({
    _id: new ObjectId(),
    codeHash: hash(code),
    grantId: grant._id,
    clientId: client.clientId,
    redirectUri: request.redirectUri,
    codeChallenge: request.codeChallenge,
    resource: request.resource,
    createdAt: now,
    expiresAt: secondsFromNow(AUTHORIZATION_CODE_TTL_SECONDS),
    usedAt: null,
  })

  return { redirectTo: withParams(request.redirectUri, { code, state: request.state, iss: oauthIssuer() }) }
}

export async function denyRequest(requestId: string, userId: string) {
  const { request } = await pendingRequest(requestId)
  await requests().updateOne({ _id: requestId, status: 'pending' }, { $set: { status: 'denied', userId } })
  return {
    redirectTo: withParams(request.redirectUri, {
      error: 'access_denied',
      error_description: 'The merchant declined the request',
      state: request.state,
      iss: oauthIssuer(),
    }),
  }
}

// ---- Tokens ----

async function issueTokens(grant: GrantDoc) {
  const accessToken = randomToken(OAUTH_ACCESS_TOKEN_PREFIX)
  const refreshToken = randomToken(OAUTH_REFRESH_TOKEN_PREFIX)
  const now = new Date()
  const base = { grantId: grant._id, clientId: grant.clientId, createdAt: now, revokedAt: null, revokedReason: null }
  await tokens().insertMany([
    { _id: new ObjectId(), tokenHash: hash(accessToken), type: 'access', expiresAt: secondsFromNow(ACCESS_TOKEN_TTL_SECONDS), ...base },
    { _id: new ObjectId(), tokenHash: hash(refreshToken), type: 'refresh', expiresAt: secondsFromNow(REFRESH_TOKEN_TTL_SECONDS), ...base },
  ])
  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: ACCESS_TOKEN_TTL_SECONDS,
    refresh_token: refreshToken,
    scope: grant.scopes.join(' '),
  }
}

async function revokeGrants(grantIds: ObjectId[], byUserId: string | null) {
  if (grantIds.length === 0) return
  const now = new Date()
  await grants().updateMany({ _id: { $in: grantIds }, revokedAt: null }, { $set: { revokedAt: now, revokedByUserId: byUserId } })
  await tokens().updateMany({ grantId: { $in: grantIds }, revokedAt: null }, { $set: { revokedAt: now, revokedReason: 'revoked' } })
}

function verifyPkce(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false
  const computed = crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url')
  const a = Buffer.from(computed)
  const b = Buffer.from(challenge)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

const invalidGrant = (description: string) => new OAuthError(400, 'invalid_grant', description)

async function activeGrant(grantId: ObjectId) {
  const grant = await grants().findOne({ _id: grantId, revokedAt: null })
  if (!grant) throw invalidGrant('This connection was removed. Connect the app again.')
  return grant
}

export async function exchangeToken(body: Record<string, unknown>) {
  const grantType = single(body.grant_type)
  const clientId = single(body.client_id)
  if (!clientId) throw new OAuthError(401, 'invalid_client', 'client_id is required')
  if (!(await clients().findOne({ clientId }, { projection: { _id: 1 } }))) {
    throw new OAuthError(401, 'invalid_client', 'Unknown client')
  }

  if (grantType === 'authorization_code') {
    const code = single(body.code)
    const verifier = single(body.code_verifier)
    if (!code || !verifier) throw new OAuthError(400, 'invalid_request', 'code and code_verifier are required')

    const doc = await codes().findOneAndUpdate({ codeHash: hash(code), usedAt: null }, { $set: { usedAt: new Date() } })
    if (!doc) {
      // A code used twice may have been intercepted: shut down everything it produced.
      const used = await codes().findOne({ codeHash: hash(code) })
      if (used) await revokeGrants([used.grantId], null)
      throw invalidGrant('The authorization code is invalid or was already used')
    }
    if (doc.expiresAt.getTime() <= Date.now()) throw invalidGrant('The authorization code has expired')
    if (doc.clientId !== clientId) throw invalidGrant('The authorization code was issued to another client')
    const redirectUri = single(body.redirect_uri)
    if (redirectUri !== null && redirectUri !== doc.redirectUri) throw invalidGrant('redirect_uri does not match')
    if (!verifyPkce(verifier, doc.codeChallenge)) throw invalidGrant('PKCE verification failed')
    const resource = single(body.resource)
    if (resource && doc.resource && resource !== doc.resource) throw new OAuthError(400, 'invalid_target', 'resource does not match')

    return issueTokens(await activeGrant(doc.grantId))
  }

  if (grantType === 'refresh_token') {
    const refreshToken = single(body.refresh_token)
    if (!refreshToken) throw new OAuthError(400, 'invalid_request', 'refresh_token is required')
    const tokenHash = hash(refreshToken)
    const doc = await tokens().findOneAndUpdate(
      { tokenHash, type: 'refresh', revokedAt: null, expiresAt: { $gt: new Date() }, clientId },
      { $set: { revokedAt: new Date(), revokedReason: 'rotated' } },
    )
    if (!doc) {
      // Each refresh token works once. One that comes back after rotation was copied: end the connection.
      const known = await tokens().findOne({ tokenHash, type: 'refresh' })
      if (known?.revokedReason === 'rotated') {
        await revokeGrants([known.grantId], null)
        await tokens().updateOne({ _id: known._id }, { $set: { revokedReason: 'replay' } })
      }
      throw invalidGrant('The refresh token is invalid or expired')
    }
    return issueTokens(await activeGrant(doc.grantId))
  }

  throw new OAuthError(400, 'unsupported_grant_type', 'grant_type must be authorization_code or refresh_token')
}

/** RFC 7009. Revoking a refresh token ends the whole connection; an access token, only itself. */
export async function revokeToken(body: Record<string, unknown>) {
  const token = single(body.token)
  if (!token) throw new OAuthError(400, 'invalid_request', 'token is required')
  const doc = await tokens().findOne({ tokenHash: hash(token) })
  // Unknown tokens and tokens of other clients get the same answer, so nothing is revealed.
  const clientId = single(body.client_id)
  if (!doc || (clientId && doc.clientId !== clientId)) return
  if (doc.type === 'refresh') {
    await revokeGrants([doc.grantId], null)
  } else {
    await tokens().updateOne({ _id: doc._id, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: 'revoked' } })
  }
}

// ---- Connected apps (dashboard, per site) ----

export async function listSiteConnections(siteId: string) {
  const docs = await grants().find({ siteIds: siteId, revokedAt: null }).sort({ createdAt: -1 }).toArray()
  return docs.map((grant) => ({
    id: grant._id.toHexString(),
    appName: grant.clientName,
    redirectHost: grant.redirectHost,
    scopes: grant.scopes,
    siteCount: grant.siteIds.length,
    connectedBy: { userId: grant.userId, email: grant.userEmail },
    createdAt: grant.createdAt.toISOString(),
    lastUsedAt: grant.lastUsedAt ? grant.lastUsedAt.toISOString() : null,
  }))
}

/** Takes this site out of a connection; a connection left with no sites is ended. */
export async function disconnectSite(siteId: string, grantId: string, byUserId: string) {
  if (!ObjectId.isValid(grantId)) throw new OAuthError(404, 'not_found', 'Connection not found')
  const _id = new ObjectId(grantId)
  const updated = await grants().findOneAndUpdate(
    { _id, siteIds: siteId, revokedAt: null },
    { $pull: { siteIds: siteId } },
    { returnDocument: 'after' },
  )
  if (!updated) throw new OAuthError(404, 'not_found', 'Connection not found')
  if (updated.siteIds.length === 0) await revokeGrants([_id], byUserId)
}

// ---- Metadata (RFC 8414) ----

export function authorizationServerMetadata() {
  const issuer = oauthIssuer()
  const base = `${issuer}/api/oauth2/v1`
  return {
    issuer,
    authorization_endpoint: `${base}/authorize`,
    token_endpoint: `${base}/token`,
    registration_endpoint: `${base}/register`,
    revocation_endpoint: `${base}/revoke`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [...OAUTH_SCOPES],
    authorization_response_iss_parameter_supported: true,
    service_documentation: 'https://docs.xpress.site/api',
  }
}


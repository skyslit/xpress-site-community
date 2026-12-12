import { getDb } from '../../db'
import { CONNECTED_META_ACCOUNTS } from './schemas'
import { getOauthCallbackBaseUrl } from './oauth-callback-base'
import { oauthVerifyErrorHtml, type OauthVerifyResult } from './oauth-http'

const GRAPH_API_VERSION = 'v25.0'
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`
const TYPE = 'meta-catalog'

const REQUIRED_PERMISSIONS: Record<string, { label: string }> = {
  catalog_management: { label: 'Catalog Management' },
  business_management: { label: 'Business Management' },
}

function metaErrorHtml(innerError: string): string {
  return oauthVerifyErrorHtml({
    title: 'Meta Catalog Connection Failed',
    heading: '⚠️ Warning: Meta Catalog Connection Failed',
    body: 'Failed to connect Meta Catalog. Make sure you granted catalog and business management permissions.',
    innerError,
  })
}

function checkAllPermissions(
  permissions: Array<{ permission: string; status: string }>,
): string | null {
  const granted = new Set(
    permissions.filter((p) => p.status === 'granted').map((p) => p.permission),
  )
  const missing = Object.keys(REQUIRED_PERMISSIONS)
    .filter((perm) => !granted.has(perm))
    .map((perm) => REQUIRED_PERMISSIONS[perm].label)

  if (missing.length === 0) return null
  return `Xpress needs the following permissions: ${missing.join(', ')}.`
}

export function buildMetaCatalogConnectUrl(
  redirectUri: string,
  siteId: string,
): string | { error: string; status: number } {
  const clientId = process.env.FACEBOOK_APP_ID?.trim()
  if (!clientId) {
    return { error: 'Meta OAuth is not configured', status: 500 }
  }

  const state = encodeURIComponent(JSON.stringify({ redirectUri, siteId }))
  const effectiveRedirectUri = `${getOauthCallbackBaseUrl()}/api/meta-catalog/connect/verify`
  const scopes = ['catalog_management', 'business_management'].join(',')

  const authUrl = new URL(`https://www.facebook.com/${GRAPH_API_VERSION}/dialog/oauth`)
  authUrl.searchParams.set('client_id', clientId)
  authUrl.searchParams.set('redirect_uri', effectiveRedirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', scopes)
  authUrl.searchParams.set('state', state)

  return authUrl.toString()
}

export async function verifyMetaCatalogConnect(params: {
  code: string | null
  state: string | null
  oauthError: string | null
  oauthErrorDescription: string | null
}): Promise<OauthVerifyResult> {
  const { code, state, oauthError, oauthErrorDescription } = params

  if (!state) {
    return { kind: 'json', status: 400, body: { error: 'State is required' } }
  }

  let redirectUri: string
  let siteId: string
  try {
    const decoded = JSON.parse(decodeURIComponent(state)) as {
      redirectUri?: string
      siteId?: string
    }
    redirectUri = decoded.redirectUri || ''
    siteId = decoded.siteId || ''
  } catch {
    return { kind: 'json', status: 400, body: { error: 'Invalid state' } }
  }

  if (!redirectUri || !siteId) {
    return { kind: 'json', status: 400, body: { error: 'Invalid state payload' } }
  }

  if (oauthError) {
    return {
      kind: 'html',
      status: 400,
      html: metaErrorHtml(oauthErrorDescription || oauthError),
    }
  }

  if (!code) {
    return { kind: 'json', status: 400, body: { error: 'Code is required' } }
  }

  const redirectUriForToken = `${getOauthCallbackBaseUrl()}/api/meta-catalog/connect/verify`
  const clientId = process.env.FACEBOOK_APP_ID || ''
  const clientSecret = process.env.FACEBOOK_APP_SECRET || ''

  const accessTokenUrl = new URL(`${GRAPH_API_BASE}/oauth/access_token`)
  accessTokenUrl.searchParams.set('client_id', clientId)
  accessTokenUrl.searchParams.set('client_secret', clientSecret)
  accessTokenUrl.searchParams.set('redirect_uri', redirectUriForToken)
  accessTokenUrl.searchParams.set('code', code)

  const accessTokenData = (await (
    await fetch(accessTokenUrl.toString())
  ).json()) as {
    access_token?: string
    error?: { message?: string; type?: string }
  }

  if (accessTokenData.error?.message || !accessTokenData.access_token) {
    const message = accessTokenData.error?.message || 'Failed to exchange authorization code'
    return {
      kind: 'html',
      status: 400,
      html: metaErrorHtml(
        accessTokenData.error?.type
          ? `${accessTokenData.error.type}: ${message}`
          : message,
      ),
    }
  }

  const permissionsData = (await (
    await fetch(
      `${GRAPH_API_BASE}/me/permissions?access_token=${accessTokenData.access_token}`,
    )
  ).json()) as {
    data?: Array<{ permission: string; status: string }>
    error?: { message?: string; type?: string }
  }

  if (permissionsData.error?.message) {
    return {
      kind: 'html',
      status: 400,
      html: metaErrorHtml(
        permissionsData.error.type
          ? `${permissionsData.error.type}: ${permissionsData.error.message}`
          : permissionsData.error.message,
      ),
    }
  }

  const missingPermissions = checkAllPermissions(permissionsData.data || [])
  if (missingPermissions) {
    return { kind: 'html', status: 400, html: metaErrorHtml(missingPermissions) }
  }

  const longLivedTokenUrl = new URL(`${GRAPH_API_BASE}/oauth/access_token`)
  longLivedTokenUrl.searchParams.set('grant_type', 'fb_exchange_token')
  longLivedTokenUrl.searchParams.set('client_id', clientId)
  longLivedTokenUrl.searchParams.set('client_secret', clientSecret)
  longLivedTokenUrl.searchParams.set(
    'fb_exchange_token',
    accessTokenData.access_token,
  )

  const longLivedTokenData = (await (
    await fetch(longLivedTokenUrl.toString())
  ).json()) as {
    access_token?: string
    error?: { message?: string; type?: string }
  }

  if (longLivedTokenData.error?.message || !longLivedTokenData.access_token) {
    const message =
      longLivedTokenData.error?.message || 'Failed to obtain long-lived token'
    return {
      kind: 'html',
      status: 400,
      html: metaErrorHtml(
        longLivedTokenData.error?.type
          ? `${longLivedTokenData.error.type}: ${message}`
          : message,
      ),
    }
  }

  const meData = (await (
    await fetch(
      `${GRAPH_API_BASE}/me?fields=id,name,email&access_token=${longLivedTokenData.access_token}`,
    )
  ).json()) as {
    id?: string
    name?: string
    email?: string
    error?: { message?: string }
  }

  if (!meData.id) {
    return {
      kind: 'html',
      status: 400,
      html: metaErrorHtml(meData.error?.message || 'Invalid response from Facebook'),
    }
  }

  let catalogs: unknown[] = []
  try {
    const catalogsData = (await (
      await fetch(
        `${GRAPH_API_BASE}/me/owned_product_catalogs?fields=id,name,product_count&access_token=${longLivedTokenData.access_token}`,
      )
    ).json()) as { data?: unknown[]; error?: unknown }
    if (!catalogsData.error) {
      catalogs = catalogsData.data || []
    }
  } catch {
    // Catalogs are optional at connect time.
  }

  const db = getDb()

  await db.collection(CONNECTED_META_ACCOUNTS).updateMany(
    { facebookUserId: meData.id, isActive: true },
    { $set: { isActive: false } },
  )

  await db.collection(CONNECTED_META_ACCOUNTS).updateOne(
    { type: TYPE, siteId },
    {
      $set: {
        data: {
          code,
          shortLivedToken: accessTokenData,
          longLivedToken: longLivedTokenData,
          permissions: permissionsData.data || [],
          catalogs,
          ...meData,
        },
        facebookUserId: meData.id,
        refreshAt: new Date(Date.now() + 50 * 24 * 60 * 60 * 1000),
        isActive: true,
      },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  )

  return { kind: 'redirect', redirectUri }
}

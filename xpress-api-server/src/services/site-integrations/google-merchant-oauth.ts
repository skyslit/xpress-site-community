import { getDb } from '../../db'
import { CONNECTED_GOOGLE_ACCOUNTS } from './schemas'
import { getOauthCallbackBaseUrl } from './oauth-callback-base'
import { oauthVerifyErrorHtml, type OauthVerifyResult } from './oauth-http'

const TYPE = 'google-merchant'
const REQUIRED_SCOPE = 'https://www.googleapis.com/auth/content'

function gmcErrorHtml(innerError: string): string {
  return oauthVerifyErrorHtml({
    title: 'Google Merchant Center Connection Failed',
    heading: '⚠️ Warning: Google Merchant Center Connection Failed',
    body: 'Failed to connect Google Merchant Center. Make sure you granted Merchant Center access.',
    innerError,
  })
}

export function buildGoogleMerchantConnectUrl(
  redirectUri: string,
  siteId: string,
): string | { error: string; status: number } {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  if (!clientId) {
    return { error: 'Google OAuth is not configured', status: 500 }
  }

  const state = JSON.stringify({ redirectUri, siteId })
  const effectiveRedirectUri = `${getOauthCallbackBaseUrl()}/api/google-merchant/connect/verify`
  const scopes = [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/content',
  ].join(' ')

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authUrl.searchParams.set('client_id', clientId)
  authUrl.searchParams.set('redirect_uri', effectiveRedirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', scopes)
  authUrl.searchParams.set('access_type', 'offline')
  authUrl.searchParams.set('prompt', 'consent')
  authUrl.searchParams.set('include_granted_scopes', 'true')
  authUrl.searchParams.set('state', state)

  return authUrl.toString()
}

export async function verifyGoogleMerchantConnect(params: {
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
      html: gmcErrorHtml(oauthErrorDescription || oauthError),
    }
  }

  if (!code) {
    return { kind: 'json', status: 400, body: { error: 'Code is required' } }
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || ''
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || ''
  if (!clientId || !clientSecret) {
    return {
      kind: 'html',
      status: 500,
      html: gmcErrorHtml('Google OAuth is not configured'),
    }
  }

  const redirectUriForToken = `${getOauthCallbackBaseUrl()}/api/google-merchant/connect/verify`

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUriForToken,
      grant_type: 'authorization_code',
    }),
  })

  const tokenData = (await tokenResponse.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    scope?: string
    token_type?: string
    id_token?: string
    error?: string
    error_description?: string
  }

  if (!tokenResponse.ok || !tokenData.access_token) {
    return {
      kind: 'html',
      status: 400,
      html: gmcErrorHtml(
        String(
          tokenData.error_description ||
            tokenData.error ||
            'Failed to exchange authorization code',
        ),
      ),
    }
  }

  const grantedScopes = String(tokenData.scope || '')
    .split(/[\s,]+/)
    .filter(Boolean)

  if (!grantedScopes.includes(REQUIRED_SCOPE)) {
    return {
      kind: 'html',
      status: 400,
      html: gmcErrorHtml(
        'Xpress needs Google Merchant Center access (content scope). Please reconnect and grant all requested permissions.',
      ),
    }
  }

  let userInfo: { id?: string; email?: string; name?: string; picture?: string } = {}
  try {
    const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    })
    if (userInfoResponse.ok) {
      const data = (await userInfoResponse.json()) as {
        sub?: string
        id?: string
        email?: string
        name?: string
        picture?: string
      }
      userInfo = {
        id: data.sub || data.id,
        email: data.email,
        name: data.name,
        picture: data.picture,
      }
    }
  } catch {
    // Identity is optional.
  }

  let merchantAccounts: unknown[] = []
  try {
    const accountsResponse = await fetch(
      'https://merchantapi.googleapis.com/accounts/v1/accounts?pageSize=50',
      { headers: { Authorization: `Bearer ${tokenData.access_token}` } },
    )
    const accountsData = (await accountsResponse.json()) as { accounts?: unknown[] }
    if (accountsResponse.ok) {
      merchantAccounts = accountsData.accounts || []
    } else {
      console.warn('google-merchant accounts.list warning', accountsData)
    }
  } catch (error) {
    console.warn('google-merchant accounts.list failed', error)
  }

  const expiresInSeconds = Number(tokenData.expires_in) || 3600
  const refreshAt = new Date(
    Date.now() + Math.max(expiresInSeconds - 300, 60) * 1000,
  )

  const db = getDb()
  const existing = await db.collection(CONNECTED_GOOGLE_ACCOUNTS).findOne({
    type: TYPE,
    siteId,
  })

  const existingRefresh = (
    existing?.data as { token?: { refresh_token?: string } } | undefined
  )?.token?.refresh_token
  const refreshToken = tokenData.refresh_token || existingRefresh || null

  if (!refreshToken) {
    console.warn(
      'google-merchant: no refresh_token returned; reconnect with prompt=consent if needed',
    )
  }

  if (userInfo.id) {
    await db.collection(CONNECTED_GOOGLE_ACCOUNTS).updateMany(
      { googleUserId: userInfo.id, isActive: true },
      { $set: { isActive: false } },
    )
  }

  await db.collection(CONNECTED_GOOGLE_ACCOUNTS).updateOne(
    { type: TYPE, siteId },
    {
      $set: {
        data: {
          code,
          token: {
            access_token: tokenData.access_token,
            refresh_token: refreshToken,
            expires_in: tokenData.expires_in,
            scope: tokenData.scope,
            token_type: tokenData.token_type,
            id_token: tokenData.id_token || null,
          },
          merchantAccounts,
          ...userInfo,
        },
        googleUserId: userInfo.id || null,
        refreshAt,
        isActive: true,
        syncStatus: 'inactive',
        syncUpdatedAt: new Date(),
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAt: new Date() },
      $unset: {
        selectedMerchantId: '',
        selectedMerchantName: '',
      },
    },
    { upsert: true },
  )

  return { kind: 'redirect', redirectUri }
}

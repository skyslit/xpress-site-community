import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getOauthCallbackBaseUrl } from '../site-integrations/oauth-callback-base'
import {
  oauthVerifyErrorHtml,
  type OauthVerifyResult,
} from '../site-integrations/oauth-http'
import {
  isAllowedInstagramReturnUrl,
  readInstagramOauthState,
  signInstagramOauthState,
} from './oauth-state'

type ShortLivedTokenPayload = {
  access_token?: string
  user_id?: string | number
  permissions?: string | string[]
  error_message?: string
  error_type?: string
  data?: Array<{
    access_token?: string
    user_id?: string | number
    permissions?: string | string[]
  }>
}

function connectionErrorHtml(innerError: string): string {
  return oauthVerifyErrorHtml({
    title: 'Instagram Connection Failed',
    heading: '⚠️ Warning: Instagram Connection Failed',
    body: 'Failed to connect to Instagram. Make sure you are connecting a professional or creator account and have granted the necessary permissions.',
    innerError,
  })
}

/** Business Login may wrap the token in `data[0]` or return a flat object. */
function normalizeShortLivedToken(raw: ShortLivedTokenPayload): {
  access_token?: string
  user_id?: string | number
  permissions?: string | string[]
  error_message?: string
  error_type?: string
} {
  const entry = raw.data?.[0]
  return {
    access_token: entry?.access_token ?? raw.access_token,
    user_id: entry?.user_id ?? raw.user_id,
    permissions: entry?.permissions ?? raw.permissions,
    error_message: raw.error_message,
    error_type: raw.error_type,
  }
}

async function subscribeWebhook(accessToken: string, userId: string) {
  const url = `https://graph.instagram.com/v23.0/${userId}/subscribed_apps?subscribed_fields=messages,comments,mentions&access_token=${accessToken}`
  const response = await fetch(url, { method: 'POST' })
  if (!response.ok) {
    throw new Error(`Failed to subscribe webhook: ${response.statusText}`)
  }
  return response.json()
}

export function buildInstagramConnectUrl(
  redirectUri: string,
  siteId: string,
): string | { status: number; error: string } {
  const clientId = process.env.INSTAGRAM_CLIENT_ID?.trim()
  if (!clientId) {
    return { status: 500, error: 'Instagram client is not configured' }
  }
  if (!ObjectId.isValid(siteId)) {
    return { status: 400, error: 'A valid site ID is required' }
  }
  if (!isAllowedInstagramReturnUrl(redirectUri)) {
    return { status: 400, error: 'Redirect URI is not allowed' }
  }

  let state: string
  try {
    state = signInstagramOauthState(siteId, redirectUri)
  } catch (error) {
    console.error('instagram oauth state sign failed', error)
    return { status: 500, error: 'Instagram OAuth is not configured' }
  }

  const effectiveRedirectUri = `${getOauthCallbackBaseUrl()}/api/instagram/connect/verify`
  const scope = [
    'instagram_business_basic',
    'instagram_business_manage_messages',
    'instagram_business_manage_comments',
    'instagram_business_manage_insights',
  ].join('%2C')

  return `https://www.instagram.com/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(effectiveRedirectUri)}&response_type=code&scope=${scope}&state=${state}`
}

export async function verifyInstagramConnect(opts: {
  code: string | null
  state: string | null
  error?: string | null
  errorReason?: string | null
  errorDescription?: string | null
}): Promise<OauthVerifyResult> {
  const { code, state, error, errorReason, errorDescription } = opts

  if (!state) {
    return {
      kind: 'html',
      status: 400,
      html: connectionErrorHtml('Missing OAuth state'),
    }
  }

  const parsedState = readInstagramOauthState(state)
  if (!parsedState) {
    return {
      kind: 'html',
      status: 400,
      html: connectionErrorHtml('Invalid or expired OAuth state'),
    }
  }
  const { redirectUri, siteId } = parsedState

  if (error) {
    const detail = [error, errorReason, errorDescription].filter(Boolean).join(': ')
    return {
      kind: 'html',
      status: 400,
      html: connectionErrorHtml(detail || 'Instagram authorization was denied'),
    }
  }

  if (!code) {
    return {
      kind: 'html',
      status: 400,
      html: connectionErrorHtml('Missing authorization code'),
    }
  }

  const formData = new URLSearchParams()
  formData.append('code', code)
  formData.append('client_id', process.env.INSTAGRAM_CLIENT_ID || '')
  formData.append('client_secret', process.env.INSTAGRAM_CLIENT_SECRET || '')
  formData.append('grant_type', 'authorization_code')
  formData.append(
    'redirect_uri',
    `${getOauthCallbackBaseUrl()}/api/instagram/connect/verify`,
  )

  const accessTokenResponse = await fetch(
    'https://api.instagram.com/oauth/access_token',
    {
      method: 'POST',
      body: formData,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    },
  )
  const accessTokenData = normalizeShortLivedToken(
    (await accessTokenResponse.json()) as ShortLivedTokenPayload,
  )

  let errorMessage = accessTokenData.error_message || null
  if (errorMessage) {
    return {
      kind: 'html',
      status: 400,
      html: connectionErrorHtml(
        accessTokenData.error_type
          ? `${accessTokenData.error_type}: ${errorMessage}`
          : 'Unknown error',
      ),
    }
  }

  // Scopes were consented at authorize; Meta often omits permissions on the token payload.
  if (!accessTokenData.access_token) {
    return {
      kind: 'html',
      status: 400,
      html: connectionErrorHtml('Missing access token from Instagram'),
    }
  }

  const longLivedTokenUrl = new URL('https://graph.instagram.com/access_token')
  longLivedTokenUrl.searchParams.append('grant_type', 'ig_exchange_token')
  longLivedTokenUrl.searchParams.append(
    'client_secret',
    process.env.INSTAGRAM_CLIENT_SECRET || '',
  )
  longLivedTokenUrl.searchParams.append('access_token', accessTokenData.access_token)

  const longLivedTokenResponse = await fetch(longLivedTokenUrl.toString(), {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  })
  const longLivedTokenData = (await longLivedTokenResponse.json()) as {
    access_token?: string
    error?: { message?: string; type?: string }
  }

  errorMessage = longLivedTokenData?.error?.message || null
  if (errorMessage || !longLivedTokenData.access_token) {
    return {
      kind: 'html',
      status: 400,
      html: connectionErrorHtml(
        longLivedTokenData?.error?.type
          ? `${longLivedTokenData.error.type}: ${errorMessage}`
          : errorMessage || 'Unknown error',
      ),
    }
  }

  const meResponse = await fetch(
    `https://graph.instagram.com/me?fields=id,username,account_type,user_id&access_token=${longLivedTokenData.access_token}`,
  )
  const meData = (await meResponse.json()) as {
    id?: string
    username?: string
    account_type?: string
    user_id?: string
  }

  if (!meData?.user_id || !meData?.id) {
    return { kind: 'json', status: 400, body: { error: 'Invalid response from Instagram' } }
  }

  await subscribeWebhook(longLivedTokenData.access_token, meData.user_id)

  const db = getDb()

  await db.collection('connected-accounts').updateMany(
    { type: 'instagram', instagramUserId: meData.user_id, isActive: true },
    { $set: { isActive: false } },
  )

  await db.collection('connected-accounts').updateOne(
    { type: 'instagram', siteId },
    {
      $set: {
        data: {
          code,
          shortLivedToken: accessTokenData,
          longLivedToken: longLivedTokenData,
          ...meData,
        },
        instagramUserId: meData.user_id,
        refreshAt: moment().add(50, 'days').toDate(),
        isActive: true,
      },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  )

  return { kind: 'redirect', redirectUri }
}

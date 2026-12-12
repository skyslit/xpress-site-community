import { createHmac, timingSafeEqual } from 'crypto'

const STATE_TTL_SEC = 15 * 60
const EXPO_CALLBACK = 'instagram-connect-callback'

type OauthStatePayload = {
  siteId: string
  redirectUri: string
  exp: number
}

function sign(payloadB64: string, secret: string): string {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url')
}

function equal(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Allow http(s) dashboard returns and Expo `xpress:` / `exp:` auth-session callbacks. */
export function isAllowedInstagramReturnUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    if (url.username || url.password) return false

    if (url.protocol === 'http:' || url.protocol === 'https:') {
      const host = url.hostname.toLowerCase()
      if (host === 'localhost' || host === '127.0.0.1') return true
      const base = (process.env.BASE_DOMAIN || '').trim().toLowerCase()
      return Boolean(base) && (host === base || host.endsWith(`.${base}`))
    }

    if (url.protocol === 'xpress:' || url.protocol === 'exp:') {
      const host = url.hostname.toLowerCase()
      const pathTail =
        url.pathname.replace(/\/+$/, '').split('/').filter(Boolean).pop()?.toLowerCase() ?? ''
      return host === EXPO_CALLBACK || pathTail === EXPO_CALLBACK
    }

    return false
  } catch {
    return false
  }
}

export function signInstagramOauthState(siteId: string, redirectUri: string): string {
  const secret = process.env.JWT_SECRET?.trim()
  if (!secret) throw new Error('JWT_SECRET is not configured')

  const payloadB64 = Buffer.from(
    JSON.stringify({
      siteId,
      redirectUri,
      exp: Math.floor(Date.now() / 1000) + STATE_TTL_SEC,
    } satisfies OauthStatePayload),
  ).toString('base64url')
  return `${payloadB64}.${sign(payloadB64, secret)}`
}

export function readInstagramOauthState(
  state: string,
): { siteId: string; redirectUri: string } | null {
  try {
    const secret = process.env.JWT_SECRET?.trim()
    const dot = state.indexOf('.')
    if (!secret || dot <= 0) return null

    const payloadB64 = state.slice(0, dot)
    const sig = state.slice(dot + 1)
    if (!payloadB64 || !sig || !equal(sign(payloadB64, secret), sig)) return null

    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as OauthStatePayload

    if (
      typeof parsed.siteId !== 'string' ||
      typeof parsed.redirectUri !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null
    }

    return { siteId: parsed.siteId, redirectUri: parsed.redirectUri }
  } catch {
    return null
  }
}

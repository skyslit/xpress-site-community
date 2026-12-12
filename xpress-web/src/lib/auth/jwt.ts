/**
 * Reads claims out of a JWT without verifying the signature.
 *
 * This is only ever used to decide *when* to refresh proactively. The server is
 * the sole authority on whether a token is valid, so an attacker forging a
 * payload here gains nothing beyond making their own client refresh early.
 */
type JwtClaims = {
  exp?: number
  userId?: string
  email?: string
  roles?: string[]
}

const base64UrlDecode = (segment: string): string => {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded)

  // Round-trip through percent-encoding so multi-byte UTF-8 claims survive.
  const percentEncoded = Array.from(binary)
    .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)
    .join('')

  return decodeURIComponent(percentEncoded)
}

export const decodeJwt = (token: string): JwtClaims | null => {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null

    return JSON.parse(base64UrlDecode(payload)) as JwtClaims
  } catch {
    return null
  }
}

/** Milliseconds until the token expires, or null if it carries no usable exp. */
export const msUntilExpiry = (token: string): number | null => {
  const exp = decodeJwt(token)?.exp
  if (typeof exp !== 'number') return null

  return exp * 1000 - Date.now()
}

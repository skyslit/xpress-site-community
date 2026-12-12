import { PATHS } from './paths'

/**
 * Guards the ?next parameter against becoming an open redirect.
 *
 * Only same-origin relative paths are allowed. Rejecting anything that does not
 * start with a single forward slash blocks absolute URLs, and the explicit
 * checks below block the protocol-relative forms ("//evil.com" and "/\evil.com")
 * that browsers happily resolve to another origin.
 *
 * Site-scoped paths are allowed here so session-expiry can restore deep links.
 * Ownership is enforced later by SitePage (unknown slug → home).
 */
export const safeRedirect = (value: string | null | undefined, fallback: string = PATHS.root) => {
  if (!value) return fallback

  const normalized = value.trim()

  if (!normalized.startsWith('/')) return fallback
  if (normalized.startsWith('//')) return fallback
  if (normalized.startsWith('/\\')) return fallback
  if (normalized.includes('\\')) return fallback

  return normalized
}

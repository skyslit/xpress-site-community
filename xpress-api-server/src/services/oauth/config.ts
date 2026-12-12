import { isStandaloneMode } from '../../lib/standalone-mode'

/**
 * OAuth 2.1 authorization server for apps merchants connect, such as AI assistants through the
 * Xpress MCP server. Cloud only: off unless MCP_OAUTH_ENABLED=true, and never in standalone mode.
 *
 * Environment:
 * - MCP_OAUTH_ENABLED: "true" to mount the endpoints
 * - OAUTH_ISSUER: this server's public origin, e.g. https://services.xpress.site (http://localhost:3081 locally)
 * - OAUTH_CONSENT_URL: the dashboard's consent page, e.g. https://web.xpress.site/oauth/consent
 */
export function isOAuthServerEnabled(): boolean {
  return String(process.env.MCP_OAUTH_ENABLED || '').trim().toLowerCase() === 'true' && !isStandaloneMode()
}

function requiredUrl(name: string): string {
  const value = String(process.env[name] || '').trim().replace(/\/+$/, '')
  if (!value) throw new Error(`${name} must be set when MCP_OAUTH_ENABLED=true`)
  return value
}

export function oauthIssuer(): string {
  return requiredUrl('OAUTH_ISSUER')
}

export function oauthConsentUrl(): string {
  return requiredUrl('OAUTH_CONSENT_URL')
}

// Collection names, prefixes and hashing must match the server that checks these tokens on
// requests. They are defined here because the public @skyslit/xpress-defense package has no
// OAuth support.
export const OAUTH_ACCESS_TOKEN_PREFIX = 'xpo_'
export const OAUTH_REFRESH_TOKEN_PREFIX = 'xpr_'
export const OAUTH_CODE_PREFIX = 'xpa_'
export const OAUTH_CLIENT_ID_PREFIX = 'xpc_'
export const OAUTH_TOKEN_COLLECTION = 'oauth_tokens'
export const OAUTH_GRANT_COLLECTION = 'oauth_grants'
export const OAUTH_CLIENT_COLLECTION = 'oauth_clients'
export const OAUTH_REQUEST_COLLECTION = 'oauth_requests'
export const OAUTH_CODE_COLLECTION = 'oauth_codes'

/** Scopes an app can ask for. Each is also the site role the matching API endpoints require. */
export const OAUTH_SCOPES = ['products', 'orders'] as const
export type OAuthScope = (typeof OAUTH_SCOPES)[number]

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60
export const AUTHORIZATION_CODE_TTL_SECONDS = 5 * 60
/** How long a merchant has to finish the consent page. */
export const AUTHORIZATION_REQUEST_TTL_SECONDS = 15 * 60

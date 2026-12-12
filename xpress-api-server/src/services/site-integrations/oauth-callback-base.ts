/** Facebook/Google OAuth redirect_uri origin (must match IdP console whitelist). */
export function getOauthCallbackBaseUrl(): string {
  const configured = process.env.INSTAGRAM_CALLBACK_BASE_URL?.trim()
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  const baseDomain = process.env.BASE_DOMAIN?.trim() || 'xpress.site'
  return `https://social.${baseDomain}`
}

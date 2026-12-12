/**
 * STANDALONE_MODE="true" runs the deployment as a self-hosted, single-site
 * install: the storefront serves one site, and admins sign in with a password
 * (routes/auth/standalone.ts) instead of emailed one-time codes.
 */
export function isStandaloneMode(): boolean {
    return String(process.env.STANDALONE_MODE || '').trim().toLowerCase() === 'true';
}

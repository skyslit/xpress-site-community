/**
 * STANDALONE_MODE="true" runs the deployment as a single-site install:
 * the storefront serves the first site in the `sites` collection for every
 * host, instead of resolving the site from the request's domain.
 */
export function isStandaloneMode(): boolean {
    return String(process.env.STANDALONE_MODE || '').trim().toLowerCase() === 'true';
}

/**
 * The admin app's public URL in standalone mode (XPRESS_ADMIN_URL, without a
 * trailing slash), or null outside standalone mode or when it is not a valid
 * http(s) URL.
 */
export function standaloneAdminUrl(): string | null {
    if (!isStandaloneMode()) return null;
    const raw = String(process.env.XPRESS_ADMIN_URL || '').trim();
    if (!raw) return null;
    try {
        const url = new URL(raw);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        return raw.replace(/\/+$/, '');
    } catch {
        return null;
    }
}

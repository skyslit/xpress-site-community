/**
 * Self-hosted installs publish the plugins service at PLUGINS_PUBLIC_URL (the
 * catalogue baseUrls start with it), which may not be reachable from inside the
 * container when host ports are remapped. Server-side calls to it are sent to
 * PLUGINS_INTERNAL_URL instead. Both are unset on the hosted product, where the
 * URL is returned unchanged.
 */
export function toInternalPluginUrl(url: string): string {
    const publicUrl = (process.env.PLUGINS_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    const internalUrl = (process.env.PLUGINS_INTERNAL_URL || '').trim().replace(/\/+$/, '');
    if (!publicUrl || !internalUrl) return url;
    if (url === publicUrl || url.startsWith(`${publicUrl}/`) || url.startsWith(`${publicUrl}?`)) {
        return `${internalUrl}${url.slice(publicUrl.length)}`;
    }
    return url;
}

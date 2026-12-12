import type express from 'express'

/**
 * Public origin of this service, without a trailing slash.
 * PLUGINS_PUBLIC_URL wins (self-hosted: e.g. http://localhost:5090, where nginx
 * forwards /pgs/ and /shipping/ here); otherwise https://plugins.<BASE_DOMAIN>.
 * Null when neither is set.
 */
export function pluginsPublicUrl(): string | null {
    const explicit = (process.env.PLUGINS_PUBLIC_URL || '').trim().replace(/\/+$/, '')
    if (explicit) return explicit
    const baseDomain = (process.env.BASE_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')
    return baseDomain ? `https://plugins.${baseDomain}` : null
}

/**
 * Origin plus mount path of the router handling this request, for links back to
 * this plugin (checkout pages, callbacks). With PLUGINS_PUBLIC_URL set the links
 * always use it, so they match the catalogue baseUrl even when a server-side
 * caller reached this service on an internal address. Otherwise they follow the
 * request's host, as before.
 */
export function pluginOrigin(req: express.Request): string {
    const explicit = (process.env.PLUGINS_PUBLIC_URL || '').trim().replace(/\/+$/, '')
    if (explicit) return `${explicit}${req.baseUrl}`
    const forwarded = req.get('x-forwarded-proto')
    const proto = (forwarded ? forwarded.split(',')[0] : req.protocol || 'http').trim()
    const host = req.get('host') || `localhost:${process.env.PORT || '3092'}`
    return `${proto}://${host}${req.baseUrl}`
}

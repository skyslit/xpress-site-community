import type { Response } from 'express'

/** Cookie-gated responses must not be stored at CDN edge (Cloudflare). */
export function setCookieGatedNoStore(res: Response) {
  res.set('Cache-Control', 'private, no-store')
  res.set('CDN-Cache-Control', 'no-store')
  res.set('Cloudflare-CDN-Cache-Control', 'no-store')
}

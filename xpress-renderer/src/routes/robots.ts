import { Request, Response, NextFunction } from 'express';
import { getCanonicalDomain } from '../utils/canonical-domain';
import * as siteRepository from '../repositories/site-repository';

/**
 * Returns robots.txt content for the site. Uses canonical domain from DB (same as sitemap).
 */
function getRobotsTxt(baseUrl: string): string {
    const base = baseUrl.replace(/\/$/, '');
    return `User-agent: *
Allow: /

# Block private routes
Disallow: /admin
Disallow: /api
Disallow: /checkout
Disallow: /cart
Disallow: /orders

Sitemap: ${base}/sitemap.xml
`;
}

export async function robotsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
    const host = req.headers['host']?.split(':')[0];
    if (!host) {
        return next();
    }
    const site = await siteRepository.findByDomain(host);
    if (!site) {
        return next();
    }
    const domain = await getCanonicalDomain(site);
    if (!domain) {
        return next();
    }
    const baseUrl = `https://${domain}`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(getRobotsTxt(baseUrl));
}

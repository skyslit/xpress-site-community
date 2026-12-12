import { Request, Response, NextFunction } from 'express';
import { ObjectId } from 'mongodb';
import { getDb } from '../db';
import { getCanonicalDomain } from '../utils/canonical-domain';
import * as siteRepository from '../repositories/site-repository';
import * as productRepository from '../repositories/product-repository';
import * as categoryRepository from '../repositories/category-repository';
import * as collectionRepository from '../repositories/collection-repository';
import { logCaught } from '../lib/story-log';

const SITEMAP_NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const SITEMAP_INDEX_NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const SITEMAP_URL_LIMIT = 50000;

function escapeXml(unsafe: string): string {
    return unsafe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function urlEntry(
    baseUrl: string,
    path: string,
    changefreq = 'weekly',
    priority = '0.8',
    lastmod?: Date | string
): string {
    const loc = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) + path : baseUrl + path;
    const escaped = escapeXml(loc);
    const lastmodTag =
        lastmod != null
            ? `<lastmod>${(typeof lastmod === 'string' ? new Date(lastmod) : lastmod).toISOString().split('T')[0]}</lastmod>`
            : '';
    return `<url><loc>${escaped}</loc>${lastmodTag}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`;
}

type SitemapEntry = { path: string; changefreq: string; priority: string; lastmod?: Date };

/**
 * Builds sitemap XML for a site. Input: siteId and baseUrl (e.g. https://example.com).
 * When total URLs exceed SITEMAP_URL_LIMIT, pass part (0-based) to get that chunk, or omit to get sitemap index.
 */
export async function getSitemapXml(
    siteId: string,
    baseUrl: string,
    options?: { part?: number }
): Promise<string> {
    const seen = new Set<string>();
    const entries: SitemapEntry[] = [];

    function add(path: string, changefreq = 'weekly', priority = '0.8', lastmod?: Date | string) {
        if (seen.has(path)) return;
        seen.add(path);
        const date =
            lastmod != null ? (typeof lastmod === 'string' ? new Date(lastmod) : lastmod) : undefined;
        if (date != null && isNaN(date.getTime())) return; // skip invalid dates
        entries.push({ path, changefreq, priority, lastmod: date });
    }

    // Parallel DB queries
    const [pages, products, categories, collections] = await Promise.all([
        getDb()
            .collection('pages')
            .find({ siteId: ObjectId.createFromHexString(siteId) })
            .toArray(),
        productRepository.find({ siteId: String(siteId) }),
        categoryRepository.find({ siteId: String(siteId) }),
        collectionRepository.find({ siteId: String(siteId) })
    ]);

    // 1. Main entry points
    add('/', 'weekly', '1.0');
    add('/products', 'weekly', '0.9');

    // 2. Custom / section pages (e.g. category landing pages)
    for (const page of pages) {
        const pageType = page.pageType || 'custom';
        if (pageType === 'link' || pageType === 'Link') continue;
        if (page.slug === 'home') continue;
        if (page.slug) {
            add(`/${page.slug}`, 'weekly', '0.8', page.updatedAt);
        }
    }

    // 3. Product detail pages
    for (const p of products) {
        if (p?.slug) {
            add(`/products/${encodeURIComponent(p.slug)}`, 'weekly', '0.8', p.updatedAt);
        }
    }

    // 4. Category and collection listing URLs
    for (const c of categories) {
        if (c?.slug) {
            add(`/products?category=${encodeURIComponent(c.slug)}`, 'weekly', '0.7', c.updatedAt);
        }
    }
    for (const c of collections) {
        if (c?.slug) {
            add(`/products?collection=${encodeURIComponent(c.slug)}`, 'weekly', '0.7', c.updatedAt);
        }
    }

    // 5. Policy pages and utility (cart/checkout omitted – not indexable)
    add('/privacy-policy', 'monthly', '0.4');
    add('/terms-and-conditions', 'monthly', '0.4');
    add('/refund-policy', 'monthly', '0.4');
    add('/shipping-policy', 'monthly', '0.4');
   

    const part = options?.part;
    const total = entries.length;

    if (total > SITEMAP_URL_LIMIT && part === undefined) {
        // Return sitemap index
        const partCount = Math.ceil(total / SITEMAP_URL_LIMIT);
        const sitemaps: string[] = [];
        for (let i = 0; i < partCount; i++) {
            const partUrl = `${baseUrl}/sitemap.xml?part=${i}`;
            sitemaps.push(
                `<sitemap><loc>${escapeXml(partUrl)}</loc><lastmod>${new Date().toISOString().split('T')[0]}</lastmod></sitemap>`
            );
        }
        const indexBody = sitemaps.join('');
        return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="${SITEMAP_INDEX_NS}">${indexBody}</sitemapindex>`;
    }

    const start = part != null ? part * SITEMAP_URL_LIMIT : 0;
    const end =
        part != null
            ? Math.min((part + 1) * SITEMAP_URL_LIMIT, total)
            : total;
    const chunk = entries.slice(start, end);
    const urlset = chunk
        .map((e) => urlEntry(baseUrl, e.path, e.changefreq, e.priority, e.lastmod))
        .join('');
    return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="${SITEMAP_NS}">${urlset}</urlset>`;
}

export async function sitemapHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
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
    const siteId = site._id.toString();
    const baseUrl = `https://${domain}`.replace(/\/$/, '');
    const part = req.query.part !== undefined ? parseInt(String(req.query.part), 10) : undefined;
    const partNum = Number.isInteger(part) && part >= 0 ? part : undefined;
    try {
        const xml = await getSitemapXml(siteId, baseUrl, partNum !== undefined ? { part: partNum } : undefined);
        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.send(xml);
    } catch (err) {
        logCaught('Sitemap failed', err);
        next(err);
    }
}

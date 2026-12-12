import { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getDb } from '../db';
import { getSiteFromHost } from '../repo';
import { logCaught } from '../lib/story-log';

// Helper to get siteId from request (same approach as other store routes)
async function getSiteIdFromRequest(req: Request): Promise<string | null> {
    let siteId = null;

    const host = req.headers['host']?.split(':')[0];
    if (host) {
        const site = await getSiteFromHost(host);
        if (site) {
            siteId = site._id.toString();
        }
    }

    // Fallback: allow explicit siteId (useful for local/dev)
    if (!siteId && typeof req.query.siteId === 'string') {
        siteId = req.query.siteId;
    }

    return siteId || null;
}

// GET - Get page links (for footer support, etc.)
// Defaults to custom/link pages only to avoid store pages.
export async function getPageLinks(req: Request, res: Response) {
    try {
        const siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        if (!ObjectId.isValid(siteId)) {
            return res.status(400).json({ error: 'Invalid siteId format' });
        }

        const typesParam = (req.query.pageTypes as string) || 'custom,link';
        const allowedTypes = new Set(typesParam.split(',').map((t) => t.trim()).filter(Boolean));

        const db = getDb();
        const pagesCollection = db.collection('pages');

        const pages = await pagesCollection
            .find({ siteId: ObjectId.createFromHexString(siteId) })
            .sort({ order: 1 })
            .toArray();

        const links = pages
            .filter((page: any) => {
                const pageType = page.pageType || 'custom';
                return allowedTypes.has(pageType);
            })
            .map((page: any) => {
                const pageType = page.pageType || 'custom';
                const label = page.name || page.slug || 'Untitled';
                let url = '#';

                if (pageType === 'link') {
                    url = page.linkUrl || '#';
                } else {
                    url = page.slug ? `/${page.slug}` : '#';
                }

                return {
                    label,
                    url,
                    slug: page.slug || '',
                    pageType
                };
            })
            // remove broken links
            .filter((l: any) => l.url && l.url !== '#');

        return res.json({ links });
    } catch (error) {
        logCaught('Page links failed', error);
        return res.status(500).json({ error: 'Failed to fetch page links' });
    }
}


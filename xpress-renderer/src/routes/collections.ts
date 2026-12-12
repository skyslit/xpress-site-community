import { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getSiteFromHost } from '../repo';
import * as collectionRepository from '../repositories/collection-repository';
import { logCaught } from '../lib/story-log';

// Helper to get siteId from request (same approach as products/categories)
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

// GET - Get collections listing (for footer, navigation, etc.)
export async function getCollectionsListing(req: Request, res: Response) {
    try {
        const siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        if (!ObjectId.isValid(siteId)) {
            return res.status(400).json({ error: 'Invalid siteId format' });
        }

        const page = parseInt((req.query.page as string) || '1');
        const limit = parseInt((req.query.limit as string) || '50');
        const sortBy = (req.query.sortBy as string) || 'createdAt';
        const sortOrder = ((req.query.sortOrder as string) || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';
        const search = (req.query.search as string) || undefined;

        // Build query filter
        const filter: any = { siteId };
        if (search) {
            filter.$or = [
                { title: { $regex: search, $options: 'i' } },
                { subtitle: { $regex: search, $options: 'i' } }
            ];
        }

        // Build sort object
        const sort: any = {};
        sort[sortBy] = sortOrder === 'asc' ? 1 : -1;

        // Pagination
        const totalCount = await collectionRepository.countDocuments(filter);
        const totalPages = Math.ceil(totalCount / limit);
        const safePage = Math.max(1, page);
        const skip = (safePage - 1) * limit;

        const collections = await collectionRepository.find(filter, {
            sort,
            skip,
            limit
        });

        return res.json({
            collections,
            pagination: {
                currentPage: safePage,
                totalPages,
                totalCount,
                hasNext: safePage < totalPages,
                hasPrev: safePage > 1
            }
        });
    } catch (error) {
        logCaught('Collection listing failed', error);
        return res.status(500).json({ error: 'Failed to fetch collections' });
    }
}


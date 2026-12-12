import { Request, Response } from 'express';
import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getSiteFromHost } from '../repo';
import * as productRepository from '../repositories/product-repository';
import { logCaught } from '../lib/story-log';

// GET - Search products for a site
export async function searchProducts(req: Request, res: Response) {
    try {
        // Try to get siteId from query params first, otherwise from host
        let siteId = req.query.siteId as string;
        
        if (!siteId) {
            const host = req.headers['host']?.split(':')[0];
            if (host) {
                const site = await getSiteFromHost(host);
                if (site) {
                    siteId = site._id.toString();
                }
            }
        }

        const limit = parseInt(req.query.limit as string || '20');
        const page = parseInt(req.query.page as string || '1');
        const search = (req.query.search as string || req.query.q as string || '').trim();
        const inStock = req.query.inStock as string | undefined;
        const isFeatured = req.query.isFeatured as string | undefined;
        const sortBy = (req.query.sortBy as string || 'createdAt');
        const sortOrder = (req.query.sortOrder as string || 'desc');

        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        if (!ObjectId.isValid(siteId)) {
            return res.status(400).json({ error: 'Invalid siteId format' });
        }

        // Build query filter
        const filter: any = { siteId };
        
        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { brand: { $regex: search, $options: 'i' } },
                { productCode: { $regex: search, $options: 'i' } }
            ];
        }
        
        if (inStock !== null && inStock !== undefined) {
            filter.inStock = inStock === 'true';
        }

        if (isFeatured !== null && isFeatured !== undefined) {
            filter.isFeatured = isFeatured === 'true';
        }

        // Calculate pagination
        const skip = (page - 1) * limit;

        // Build sort object
        const sort: any = {};
        
        // Special handling for featured products sorting
        if (sortBy === 'featureSortIndex') {
            // For featured products, sort by featureSortIndex first, then by createdAt
            sort.isFeatured = -1; // Featured products first
            sort.featureSortIndex = sortOrder === 'desc' ? -1 : 1;
            sort.createdAt = -1; // Then by creation date
        } else {
            sort[sortBy] = sortOrder === 'desc' ? -1 : 1;
        }

        // Get products
        const products = await productRepository.find(filter, {
            sort,
            skip,
            limit
        });

        // Get total count
        const totalCount = await productRepository.countDocuments(filter);

        return res.json({
            products,
            pagination: {
                page,
                limit,
                totalCount,
                totalPages: Math.ceil(totalCount / limit),
                hasNext: page < Math.ceil(totalCount / limit),
                hasPrev: page > 1
            }
        });

    } catch (error) {
        logCaught('Product search failed', error);
        return res.status(500).json({ error: 'Failed to fetch products' });
    }
}

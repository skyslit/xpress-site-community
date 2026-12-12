import { Request, Response } from 'express';
import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getSiteFromHost } from '../repo';
import * as productRepository from '../repositories/product-repository';
import * as categoryRepository from '../repositories/category-repository';
import * as collectionRepository from '../repositories/collection-repository';
import { logCaught, setLogSite } from '../lib/story-log';

// Helper to get siteId from request
async function getSiteIdFromRequest(req: Request): Promise<string | null> {
    let siteId = null;
    
    const host = req.headers['host']?.split(':')[0];
    if (host) {
        const site = await getSiteFromHost(host);
        if (site) {
            siteId = site._id.toString();
            setLogSite(siteId);
        }
    }
    
    return siteId || null;
}

/** Fields needed for listing cards + enrichProductSync (inStock / imageUrls / media). */
const LISTING_PRODUCT_PROJECTION = {
    _id: 1,
    siteId: 1,
    slug: 1,
    name: 1,
    brand: 1,
    price: 1,
    originalPrice: 1,
    images: 1,
    imageOptions: 1,
    media: 1,
    productOptions: 1,
    isDigital: 1,
    inStock: 1,
    isNew: 1,
    isOnSale: 1,
    isCustomisable: 1,
    customerRatings: 1,
    createdAt: 1,
    rating: 1,
    hideProductPriceGlobally: 1,
    disablePrice: 1,
    hasProductOptions: 1,
} as const;

function emptyListingResponse(page: number) {
    return {
        products: [],
        pagination: {
            currentPage: page,
            totalPages: 0,
            totalProducts: 0,
            hasNext: false,
            hasPrev: false
        },
        filters: {
            brands: [],
        }
    };
}

// GET - Get products listing with filters
export async function getProductsListing(req: Request, res: Response) {
    try {
        const siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        if (!ObjectId.isValid(siteId)) {
            return res.status(400).json({ error: 'Invalid siteId format' });
        }

        // Support both 'q' and 'keyword' for search query
        const keyword = (req.query.q as string || req.query.keyword as string || undefined);
        const category = req.query.category as string | undefined;
        const collection = req.query.collection as string | undefined;
        const page = parseInt(req.query.page as string || '1');
        const limit = parseInt(req.query.limit as string || '12');
        const sortBy = (req.query.sortBy as string) || undefined;
        const sortOrder = (req.query.sortOrder as string || 'desc');
        const minPrice = req.query.minPrice as string | undefined;
        const maxPrice = req.query.maxPrice as string | undefined;
        const brands = req.query.brands ? (req.query.brands as string).split(',').filter(Boolean) : [];
        const inStock = req.query.inStock as string | undefined;
        const isNew = req.query.isNew as string | undefined;

        const db = getDb();
        const collectionProductsCollection = db.collection('collectionProducts');
        const productsCollection = db.collection('products');

        // Build the base query against products only
        const query: any = { siteId };

        // Add keyword search
        if (keyword) {
            query.$or = [
                { name: { $regex: keyword, $options: 'i' } },
                { description: { $regex: keyword, $options: 'i' } },
                { brand: { $regex: keyword, $options: 'i' } }
            ];
        }

        // Add price range filter
        if (minPrice || maxPrice) {
            query.price = {};
            if (minPrice) query.price.$gte = parseFloat(minPrice);
            if (maxPrice) query.price.$lte = parseFloat(maxPrice);
        }

        // Add brand filter
        if (brands.length > 0) {
            query.brand = { $in: brands };
        }

        // Add stock filter
        if (inStock === 'true') {
            query.inStock = true;
        }

        // Add new arrivals filter
        if (isNew === 'true') {
            query.isNew = true;
        }

        // Category filter via denormalized linkedCategories on products
        if (category) {
            const categoryDoc = await categoryRepository.findBySlug(category, siteId);

            if (!categoryDoc) {
                return res.json(emptyListingResponse(page));
            }

            query['linkedCategories.categoryId'] = categoryDoc._id.toString();
        }

        // Handle collection filter
        if (collection) {
            const collectionDoc = await collectionRepository.findBySlug(collection, siteId);

            if (!collectionDoc) {
                return res.json(emptyListingResponse(page));
            }

            const collectionProducts = await collectionProductsCollection
                .find({ siteId, collectionId: collectionDoc._id.toString() })
                .project({ productId: 1 })
                .toArray();
            
            const productIds = collectionProducts.map(cp => new ObjectId(cp.productId));
            if (productIds.length === 0) {
                return res.json(emptyListingResponse(page));
            }
            query._id = { $in: productIds };
        }

        // Build sort object (default: newest first)
        const sort: any = {};
        const effectiveSortBy = sortBy || 'createdAt';
        switch (effectiveSortBy) {
            case 'price':
                sort.price = sortOrder === 'asc' ? 1 : -1;
                break;
            case 'rating':
                sort.rating = sortOrder === 'asc' ? 1 : -1;
                break;
            case 'name':
                sort.name = sortOrder === 'asc' ? 1 : -1;
                break;
            case 'createdAt':
            default:
                sort.createdAt = sortOrder === 'asc' ? 1 : -1;
                break;
        }

        const skip = (page - 1) * limit;

        const rawProducts = await productsCollection
            .find(query)
            .project(LISTING_PRODUCT_PROJECTION)
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .toArray();

        // Listing cards are image-led; skip video DB joins for speed.
        const products = rawProducts.map((product) =>
            productRepository.enrichProductSync(product),
        );
        const hasNext = products.length === limit;

        // Brand filter options from product_brands (synced by worker / store create)
        const uniqueBrands = await productRepository.findListingBrands(siteId);

        return res.json({
            products,
            pagination: {
                currentPage: page,
                totalPages: 0,
                totalProducts: 0,
                hasNext,
                hasPrev: page > 1
            },
            filters: {
                brands: uniqueBrands,
            }
        });

    } catch (error) {
        logCaught('Product listing failed', error);
        return res.status(500).json({ error: 'Failed to fetch products' });
    }
}

// GET - Get related products for a given product slug
// Strategy:
// - Prefer products in the same category (via categoryProducts join collection)
// - Fallback to same brand
// - Exclude the current product
export async function getRelatedProducts(req: Request, res: Response) {
    try {
        const siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        const slug = (req.query.slug as string) || (req.query.p as string) || '';
        if (!slug) {
            return res.status(400).json({ error: 'slug is required' });
        }

        const limit = Math.max(1, Math.min(12, parseInt((req.query.limit as string) || '8')));

        const db = getDb();
        const categoryProductsCollection = db.collection('categoryProducts');

        // Listing-related only needs id + brand — skip full PDP video enrich.
        const product = await db.collection('products').findOne(
            { siteId: String(siteId), slug: String(slug) },
            { projection: { _id: 1, brand: 1 } },
        );
        if (!product) {
            return res.status(404).json({ error: 'Product not found' });
        }

        const currentProductIdStr = (product as any)?._id?.toString?.() || '';

        // 1) Category-based related products
        let related: any[] = [];
        try {
            if (currentProductIdStr) {
                const categoryProduct = await categoryProductsCollection.findOne({
                    siteId: String(siteId),
                    productId: currentProductIdStr
                });

                const categoryId = (categoryProduct as any)?.categoryId;
                if (categoryId) {
                    const sameCategoryJoins = await categoryProductsCollection
                        .find({ siteId: String(siteId), categoryId: String(categoryId) })
                        .limit(60)
                        .toArray();

                    const productIds = sameCategoryJoins
                        .map((cp: any) => cp?.productId)
                        .filter((id: any) => typeof id === 'string' && id && id !== currentProductIdStr)
                        .filter((id: string) => ObjectId.isValid(id))
                        .slice(0, 40)
                        .map((id: string) => ObjectId.createFromHexString(id));

                    if (productIds.length > 0) {
                        related = await productRepository.find(
                            { siteId: String(siteId), _id: { $in: productIds } },
                            {
                                sort: { createdAt: -1 },
                                limit
                            }
                        );
                    }
                }
            }
        } catch (e) {
            logCaught('Related products failed', e, { productId: req.query.productId || req.params.productId }, { level: 'warn' });
        }

        // 2) Brand-based fallback
        if (!related || related.length === 0) {
            const brand = (product as any)?.brand;
            if (brand) {
                related = await productRepository.find(
                    {
                        siteId: String(siteId),
                        brand: String(brand),
                        ...(ObjectId.isValid(currentProductIdStr)
                            ? { _id: { $ne: ObjectId.createFromHexString(currentProductIdStr) } }
                            : {})
                    },
                    {
                        sort: { createdAt: -1 },
                        limit
                    }
                );
            }
        }

        // Final filter (just in case)
        if (related && currentProductIdStr) {
            related = related.filter((p) => (p as any)?._id?.toString?.() !== currentProductIdStr);
        }

        return res.json({ relatedProducts: related || [] });
    } catch (error) {
        logCaught('Related products failed', error, { productId: req.query.productId || req.params.productId });
        return res.status(500).json({ error: 'Failed to fetch related products' });
    }
}

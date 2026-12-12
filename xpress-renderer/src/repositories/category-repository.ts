import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getAssetUrl } from '../renderer-utils/get-asset-url';

/**
 * Enriches a category document with bannerImageUrl
 * Internal function used by the repository
 */
function enrichCategory(category: any): any {
    if (!category) return category;
    
    const bannerImageId = category.bannerImage;
    const siteId = category.siteId || '';
    const bannerImageUrl = (bannerImageId && siteId) 
        ? getAssetUrl(siteId, bannerImageId)
        : null;
    
    return {
        ...category,
        bannerImageUrl
    };
}

/**
 * Enriches an array of category documents with bannerImageUrl
 * Internal function used by the repository
 */
function enrichCategories(categories: any[]): any[] {
    return categories.map(category => enrichCategory(category));
}

const getCollection = () => getDb().collection('categories');

/**
 * Find a single category by query and enrich with bannerImageUrl
 */
export async function findOne(query: any): Promise<any | null> {
    const category = await getCollection().findOne(query);
    return enrichCategory(category);
}

/**
 * Find multiple categories by query and enrich each with bannerImageUrl
 * Supports optional sort, skip, and limit options
 */
export async function find(
    query: any,
    options?: {
        sort?: any;
        skip?: number;
        limit?: number;
    }
): Promise<any[]> {
    let findQuery = getCollection().find(query);
    
    if (options?.sort) {
        findQuery = findQuery.sort(options.sort);
    }
    if (options?.skip !== undefined) {
        findQuery = findQuery.skip(options.skip);
    }
    if (options?.limit !== undefined) {
        findQuery = findQuery.limit(options.limit);
    }
    
    const categories = await findQuery.toArray();
    return enrichCategories(categories);
}

/**
 * Find a category by ID and enrich with bannerImageUrl
 */
export async function findById(id: string | ObjectId, siteId: string): Promise<any | null> {
    const categoryId = typeof id === 'string' ? ObjectId.createFromHexString(id) : id;
    return findOne({ _id: categoryId, siteId: String(siteId) });
}

/**
 * Find a category by slug and enrich with bannerImageUrl
 */
export async function findBySlug(slug: string, siteId: string): Promise<any | null> {
    return findOne({ siteId: String(siteId), slug: String(slug) });
}

/**
 * Find multiple categories by IDs and enrich each with bannerImageUrl
 * Preserves order based on the provided IDs array
 */
export async function findByIds(ids: string[], siteId: string): Promise<any[]> {
    if (!ids || ids.length === 0) {
        return [];
    }
    
    const objectIds = ids
        .filter(id => id && ObjectId.isValid(id))
        .map(id => ObjectId.createFromHexString(id));
    
    if (objectIds.length === 0) {
        return [];
    }
    
    const categories = await getCollection()
        .find({
            _id: { $in: objectIds },
            siteId: String(siteId)
        })
        .toArray();
    
    // Preserve order based on provided IDs
    const categoriesById = new Map<string, any>(
        categories.map((c: any) => [c?._id?.toString?.() ?? String(c?._id), c])
    );
    const orderedCategories = ids
        .map((id) => categoriesById.get(String(id)))
        .filter(Boolean);
    
    return enrichCategories(orderedCategories);
}

/**
 * Count documents matching the query
 */
export async function countDocuments(query: any): Promise<number> {
    return getCollection().countDocuments(query);
}


import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getAssetUrl } from '../renderer-utils/get-asset-url';

/**
 * Enriches a collection document with bannerImageUrl
 * Internal function used by the repository
 */
function enrichCollection(collection: any): any {
    if (!collection) return collection;
    
    const bannerImageId = collection.bannerImage;
    const siteId = collection.siteId || '';
    const bannerImageUrl = (bannerImageId && siteId) 
        ? getAssetUrl(siteId, bannerImageId)
        : null;
    
    return {
        ...collection,
        bannerImageUrl
    };
}

/**
 * Enriches an array of collection documents with bannerImageUrl
 * Internal function used by the repository
 */
function enrichCollections(collections: any[]): any[] {
    return collections.map(collection => enrichCollection(collection));
}

const getCollection = () => getDb().collection('collections');

/**
 * Find a single collection by query and enrich with bannerImageUrl
 */
export async function findOne(query: any): Promise<any | null> {
    const collection = await getCollection().findOne(query);
    return enrichCollection(collection);
}

/**
 * Find multiple collections by query and enrich each with bannerImageUrl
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
    
    const collections = await findQuery.toArray();
    return enrichCollections(collections);
}

/**
 * Find a collection by ID and enrich with bannerImageUrl
 */
export async function findById(id: string | ObjectId, siteId: string): Promise<any | null> {
    const collectionId = typeof id === 'string' ? ObjectId.createFromHexString(id) : id;
    return findOne({ _id: collectionId, siteId: String(siteId) });
}

/**
 * Find a collection by slug and enrich with bannerImageUrl
 */
export async function findBySlug(slug: string, siteId: string): Promise<any | null> {
    return findOne({ siteId: String(siteId), slug: String(slug) });
}

/**
 * Count documents matching the query
 */
export async function countDocuments(query: any): Promise<number> {
    return getCollection().countDocuments(query);
}


import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getAssetUrl } from '../renderer-utils/get-asset-url';
import {
    hasPlayableSiteVideoUrl,
    loadSiteVideosByIds,
    mapVideoDocToSources,
    videoCdnUrl,
    videoThumbnailCdnUrl,
    type SiteVideoSources,
} from '../renderer-utils/site-video';
import {
    youtubeEmbedUrl,
    youtubeThumbnailUrl,
} from '../renderer-utils/youtube';

/**
 * Product stock information type
 */
export type ProductStockInfo = {
    inStock: boolean;
    displayStockCount: number;
    initialSelectedOption: any | null;
    minPurchaseQty: number;
};

/**
 * Calculates discount percentage from original and current price
 * Internal function used by the repository
 */
function calculateDiscountPercentage(originalPrice: number | null | undefined, currentPrice: number): number {
    if (!originalPrice || originalPrice <= currentPrice) return 0;
    return Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
}

export type ProductImageFitMode = 'cover' | 'fit';

export type ProductImageForRender = {
    kind: 'image';
    url: string;
    fitMode: ProductImageFitMode;
};

export type { SiteVideoSources };

export type ProductVideoForRender = {
    kind: 'video';
    videoId: string;
    fitMode: ProductImageFitMode;
    /** Poster used by gallery thumbs / SEO fallbacks. */
    thumbnailUrl: string | null;
    sources: SiteVideoSources;
};

export type ProductYoutubeForRender = {
    kind: 'youtube';
    thumbnailUrl: string;
    embedUrl: string;
};

export type ProductMediaForRender =
    | ProductImageForRender
    | ProductVideoForRender
    | ProductYoutubeForRender;

type ProductMediaItem =
    | { kind: 'image'; imageId: string; fitMode?: string }
    | { kind: 'video'; videoId: string; fitMode?: string }
    | { kind: 'youtube'; youtubeId: string };

/**
 * Card/listing visuals from media (images + video posters).
 * Avoids video DB lookups — safe for sync listing enrich.
 */
function getListingVisualUrls(product: any, siteId: string): ProductImageForRender[] {
    const media = resolveProductMediaItems(product);
    if (media.length === 0 || !siteId) return [];

    const visuals: ProductImageForRender[] = [];
    for (const item of media) {
        if (item.kind === 'image') {
            visuals.push({
                kind: 'image',
                url: getAssetUrl(siteId, item.imageId),
                fitMode: item.fitMode === 'fit' ? 'fit' : 'cover',
            });
            continue;
        }
        if (item.kind === 'youtube') {
            visuals.push({
                kind: 'image',
                url: youtubeThumbnailUrl(item.youtubeId),
                fitMode: 'cover',
            });
            continue;
        }
        const thumb = videoThumbnailCdnUrl(siteId, item.videoId);
        if (thumb) {
            visuals.push({
                kind: 'image',
                url: thumb,
                fitMode: 'cover',
            });
        }
    }
    return visuals;
}

function mediaFromLegacyImages(
    images: string[] | undefined,
    imageOptions?: { imageId?: string; fitMode?: string }[],
): ProductMediaItem[] {
    if (!Array.isArray(images) || images.length === 0) return [];
    return images
        .filter((imageId): imageId is string => typeof imageId === 'string' && imageId.length > 0)
        .map((imageId) => {
            const matched = (imageOptions || []).find((opt) => opt?.imageId === imageId);
            return {
                kind: 'image' as const,
                imageId,
                fitMode: matched?.fitMode === 'fit' ? 'fit' : 'cover',
            };
        });
}

function resolveProductMediaItems(product: any): ProductMediaItem[] {
    if (Array.isArray(product?.media)) {
        return product.media.filter(
            (item: any) =>
                (item?.kind === 'image' && typeof item.imageId === 'string') ||
                (item?.kind === 'video' && typeof item.videoId === 'string') ||
                (item?.kind === 'youtube' && typeof item.youtubeId === 'string'),
        );
    }
    return mediaFromLegacyImages(product?.images, product?.imageOptions);
}

function mapVideoDocToRender(
    doc: any,
    fitMode: ProductImageFitMode,
): ProductVideoForRender {
    return {
        kind: 'video',
        videoId: String(doc._id),
        fitMode,
        thumbnailUrl: videoCdnUrl(doc?.thumbnailKey),
        sources: mapVideoDocToSources(doc),
    };
}

async function getProductMediaItems(
    product: any,
    siteId: string,
): Promise<ProductMediaForRender[]> {
    const media = resolveProductMediaItems(product);
    if (media.length === 0 || !siteId) return [];

    const videoIds = media
        .filter(
            (item): item is { kind: 'video'; videoId: string; fitMode?: string } =>
                item.kind === 'video',
        )
        .map((item) => item.videoId);
    const videosById = await loadSiteVideosByIds(siteId, videoIds);

    const items: ProductMediaForRender[] = [];
    for (const item of media) {
        if (item.kind === 'image') {
            items.push({
                kind: 'image',
                url: getAssetUrl(siteId, item.imageId),
                fitMode: item.fitMode === 'fit' ? 'fit' : 'cover',
            });
            continue;
        }
        if (item.kind === 'youtube') {
            items.push({
                kind: 'youtube',
                thumbnailUrl: youtubeThumbnailUrl(item.youtubeId),
                embedUrl: youtubeEmbedUrl(item.youtubeId),
            });
            continue;
        }
        const doc = videosById.get(item.videoId);
        if (!doc) continue;
        const rendered = mapVideoDocToRender(
            doc,
            item.fitMode === 'fit' ? 'fit' : 'cover',
        );
        if (!hasPlayableSiteVideoUrl(rendered.sources)) continue;
        items.push(rendered);
    }
    return items;
}

/** SEO/OG visuals: real images first, else video posters, else listing fallback. */
function seoImageUrlsFromMedia(
    mediaItems: ProductMediaForRender[],
    product: any,
    siteId: string,
): ProductImageForRender[] {
    const images = mediaItems.filter(
        (item): item is ProductImageForRender => item.kind === 'image',
    );
    if (images.length > 0) return images;

    const posters: ProductImageForRender[] = [];
    for (const item of mediaItems) {
        if (
            (item.kind !== 'video' && item.kind !== 'youtube') ||
            !item.thumbnailUrl
        ) {
            continue;
        }
        posters.push({
            kind: 'image',
            url: item.thumbnailUrl,
            fitMode: 'cover',
        });
    }
    if (posters.length > 0) return posters;

    return getListingVisualUrls(product, siteId);
}

/**
 * Returns size chart image URL from productSizeChartImageId, or null
 */
function getProductSizeChartImageUrl(productSizeChartImageId: string | undefined, siteId: string): string | null {
    if (!productSizeChartImageId || typeof productSizeChartImageId !== 'string' || !siteId) {
        return null;
    }
    return getAssetUrl(siteId, productSizeChartImageId);
}

/**
 * Calculates product stock information from product options
 * Internal function used by the repository
 */
function getProductStockInfo(product: any): ProductStockInfo {

    const productOptions = product?.productOptions || [];
    const minPurchaseQty =
        product?.isDigital !== true &&
        product?.minPurchaseQtyEnabled === true &&
        Number(product.minPurchaseQty) >= 1
            ? Number(product.minPurchaseQty)
            : 1;


    if (product?.isDigital === true) {
        return {
            inStock: product.inStock === true,
            displayStockCount: 0,
            initialSelectedOption: null,
            minPurchaseQty: 1,
        };
    }
    
    if (!productOptions || productOptions.length === 0) {
        return {
            inStock: false,
            displayStockCount: 0,
            initialSelectedOption: null,
            minPurchaseQty,
        };
    }

    // Calculate displayStockCount: sum all options when hasProductOptions, else first option only
    const displayStockCount = product?.hasProductOptions
        ? productOptions.reduce((sum: number, opt: any) => {
            const optStock = parseInt(opt.stock) || 0;
            return sum + optStock;
        }, 0)
        : parseInt(productOptions[0]?.stock) || 0;
    
    const inStock = product?.hasProductOptions
        ? productOptions.some((opt: any) => (parseInt(opt.stock) || 0) >= minPurchaseQty)
        : (parseInt(productOptions[0]?.stock) || 0) >= minPurchaseQty;

    const initialSelectedOption = product?.hasProductOptions
        ? productOptions.find((opt: any) => {
            const optStock = parseInt(opt.stock) || 0;
            return optStock >= minPurchaseQty;
        }) || productOptions[0] || null
        : productOptions[0] || null;
    
    return {
        inStock,
        displayStockCount,
        initialSelectedOption,
        minPurchaseQty,
    };
}

/**
 * Returns whether the product is in stock, using the same productOptions-based logic as getProductStockInfo.
 * Use this for schema/SEO so availability is consistent with the repository.
 */
export function isProductInStock(product: any): boolean {
    return getProductStockInfo(product || {}).inStock;
}

/**
 * Returns whether product price should be hidden.
 * Global flag wins; otherwise falls back to product-level disablePrice.
 */
function getHideProductPrice(product: any): boolean {
    if (product?.hideProductPriceGlobally === true) {
        return true;
    }
    return product?.disablePrice === true;
}

/**
 * Enriches a product document with computed stock information, discount percentage, and media URLs
 * Internal function used by the repository
 */
async function enrichProductWithStockInfo(product: any): Promise<any> {
    if (!product) return product;

    const stockInfo = getProductStockInfo(product);
    
    // Calculate discount percentage
    const originalPrice = product.originalPrice ? parseFloat(String(product.originalPrice)) : null;
    const currentPrice = parseFloat(String(product.price || 0)) || 0;
    const discountPercentage = calculateDiscountPercentage(originalPrice, currentPrice);

    const siteId = product.siteId || '';
    const mediaItems = await getProductMediaItems(product, siteId);
    const imageUrls = seoImageUrlsFromMedia(mediaItems, product, siteId);
    const productSizeChartImageUrl = getProductSizeChartImageUrl(product.productSizeChartImageId, siteId);
    const hideProductPrice = getHideProductPrice(product);

    return {
        ...product,
        inStock: stockInfo.inStock,
        displayStockCount: stockInfo.displayStockCount,
        initialSelectedOption: stockInfo.initialSelectedOption,
        minPurchaseQty: stockInfo.minPurchaseQty,
        discountPercentage,
        imageUrls,
        mediaItems,
        productSizeChartImageUrl,
        hideProductPrice,
    };
}

const getCollection = () => getDb().collection('products');

/**
 * Find a single product by query and enrich with stock info + full mediaItems (PDP).
 */
export async function findOne(query: any): Promise<any | null> {
    const product = await getCollection().findOne(query);
    return enrichProductWithStockInfo(product);
}

/** Sync enrich without video DB lookups — listing / cards / related / search. */
export function enrichProductSync(product: any): any {
    if (!product) return product;
    const stockInfo = getProductStockInfo(product);
    const originalPrice = product.originalPrice ? parseFloat(String(product.originalPrice)) : null;
    const currentPrice = parseFloat(String(product.price || 0)) || 0;
    const discountPercentage = calculateDiscountPercentage(originalPrice, currentPrice);
    const siteId = product.siteId || '';
    // Includes video posters via CDN convention so video-only products still show a card thumb.
    const imageUrls = getListingVisualUrls(product, siteId);
    return {
        ...product,
        inStock: stockInfo.inStock,
        displayStockCount: stockInfo.displayStockCount,
        initialSelectedOption: stockInfo.initialSelectedOption,
        minPurchaseQty: stockInfo.minPurchaseQty,
        discountPercentage,
        imageUrls,
        productSizeChartImageUrl: getProductSizeChartImageUrl(
            product.productSizeChartImageId,
            siteId,
        ),
        hideProductPrice: getHideProductPrice(product),
    };
}

/**
 * Find multiple products (listing-style sync enrich — no video DB joins).
 * Use findOne / findBySlug when mediaItems are required (PDP).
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
    
    const products = await findQuery.toArray();
    return products.map(enrichProductSync);
}

/**
 * Brands for listing filter UI from denormalized product_brands (one doc per site).
 */
export async function findListingBrands(siteId: string): Promise<string[]> {
    const doc = await getDb().collection('product_brands').findOne(
        { siteId: String(siteId) },
        { projection: { brands: 1 } }
    );

    if (!doc || !Array.isArray(doc.brands)) {
        return [];
    }

    return doc.brands.filter(Boolean);
}

/**
 * Find a product by ID and enrich with stock info
 */
export async function findById(id: string | ObjectId, siteId: string): Promise<any | null> {
    const productId = typeof id === 'string' ? ObjectId.createFromHexString(id) : id;
    return findOne({ _id: productId, siteId: String(siteId) });
}

async function getProductAvgReview(siteId: string, productId: string): Promise<any | null> {
    const avgDoc = await getDb().collection('product_avg_reviews').findOne({ siteId, productId: String(productId) });

    return Object.assign({
        avgRating: 0,
        five: 0,
        four: 0,
        three: 0,
        two: 0,
        one: 0,
        total: 0,
    }, avgDoc || {});
}

/**
 * Find a product by slug and enrich with stock info
 */
export async function findBySlug(slug: string, siteId: string): Promise<any | null> {
    const product = await findOne({ siteId: String(siteId), slug: String(slug) });

    if (product) {
        product.reviewAvg = await getProductAvgReview(siteId, String(product._id));
    }

    return product;
}

/**
 * Find multiple products by IDs and enrich each with stock info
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

    const products = await find({
        _id: { $in: objectIds },
        siteId: String(siteId)
    });

    // Preserve order based on provided IDs
    const productsById = new Map<string, any>(
        products.map((p: any) => [p?._id?.toString?.() ?? String(p?._id), p])
    );
    const orderedProducts = ids
        .map((id) => productsById.get(String(id)))
        .filter(Boolean);

    return orderedProducts;
}

/**
 * Count documents matching the query
 */
export async function countDocuments(query: any): Promise<number> {
    return getCollection().countDocuments(query);
}

/**
 * Update a product document
 */
export async function updateOne(filter: any, update: any): Promise<any> {
    return getCollection().updateOne(filter, update);
}


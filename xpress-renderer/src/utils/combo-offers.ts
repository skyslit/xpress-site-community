import { ObjectId } from 'mongodb';
import { xpressOffers } from '@skyslit/xpress-defense';
import { getDb } from '../db';
import { isProductInStock } from '../repositories/product-repository';
import { gstOnExTax, toPaise } from './combo-line-split';

export type ComboOfferProductView = {
    name: string;
    imageUrl: string | null;
    href: string | null;
    priceLabel: string;
    compareAtLabel: string | null;
    isCurrent: boolean;
};

export type ComboOfferView = {
    _id: string;
    name: string;
    isFeatured: boolean;
    comboPriceLabel: string;
    customerPaysLabel: string | null;
    originalPriceLabel: string;
    saveLabel: string | null;
    addAllLabel: string;
    showEndCountdown: boolean;
    endsAt: string | null;
    products: ComboOfferProductView[];
};

export type ComboOffersPageData = {
    featured: ComboOfferView[];
    more: ComboOfferView[];
};

type LiveProduct = {
    name: string;
    imageId: string | null;
    slug: string | null;
    inStock: boolean;
};

export function formatRupee(amount: number, currencySymbol: string): string {
    return `${currencySymbol}${(Number.isFinite(amount) ? amount : 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function asNumber(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function firstImageId(images: unknown): string | null {
    if (!Array.isArray(images)) return null;
    const first = images.find((item) => typeof item === 'string' && item.trim());
    return typeof first === 'string' ? first.trim() : null;
}

function collectProductIds(docs: Record<string, unknown>[]): string[] {
    const ids = new Set<string>();
    for (const offer of docs) {
        if (!Array.isArray(offer.products)) continue;
        for (const line of offer.products) {
            if (!line || typeof line !== 'object') continue;
            const productId = (line as { productId?: unknown }).productId;
            if (typeof productId === 'string' && ObjectId.isValid(productId)) ids.add(productId);
        }
    }
    return [...ids];
}

function offerAllMembersInStock(
    offer: Record<string, unknown>,
    isInStock: (productId: string) => boolean,
): boolean {
    const lines = Array.isArray(offer.products) ? offer.products : [];
    return (
        lines.length > 0 &&
        lines.every((line) => {
            const id =
                line && typeof line === 'object'
                    ? (line as { productId?: unknown }).productId
                    : undefined;
            return typeof id === 'string' && isInStock(id);
        })
    );
}

/** False when maxOrderQuantity is set and remaining units are exhausted (0). Unset = unlimited. */
function offerHasComboUnitsLeft(offer: Record<string, unknown>): boolean {
    const max = offer.maxOrderQuantity;
    if (max === undefined || max === null) return true;
    if (typeof max !== 'number' || !Number.isInteger(max)) return true;
    return max >= 1;
}

async function loadLiveProducts(
    siteId: string,
    productIds: string[],
): Promise<{ liveById: Map<string, LiveProduct>; docsById: Map<string, Record<string, any>> }> {
    const liveById = new Map<string, LiveProduct>();
    const docsById = new Map<string, Record<string, any>>();
    if (productIds.length === 0) return { liveById, docsById };

    const docs = await getDb()
        .collection('products')
        .find(
            { siteId, _id: { $in: productIds.map((id) => new ObjectId(id)) } },
            {
                projection: {
                    images: 1,
                    name: 1,
                    slug: 1,
                    isDigital: 1,
                    inStock: 1,
                    productOptions: 1,
                    hasProductOptions: 1,
                    minPurchaseQty: 1,
                    minPurchaseQtyEnabled: 1,
                },
            },
        )
        .toArray();

    for (const doc of docs) {
        const id = String(doc._id);
        docsById.set(id, doc as Record<string, any>);
        liveById.set(id, {
            name: typeof doc.name === 'string' ? doc.name : '',
            imageId: firstImageId(doc.images),
            slug: typeof doc.slug === 'string' && doc.slug.trim() ? doc.slug.trim() : null,
            inStock: isProductInStock(doc),
        });
    }
    return { liveById, docsById };
}

function offerIncludesTax(offer: Record<string, unknown>): boolean {
    return offer.comboPriceIncludesTax !== false;
}

function productLineLabels(
    row: Record<string, unknown>,
    currencySymbol: string,
): { priceLabel: string; compareAtLabel: string | null } {
    const kept = asNumber(row.comboLinePrice);
    const base = asNumber(row.payablePrice);
    return {
        priceLabel: formatRupee(kept, currencySymbol),
        compareAtLabel: base > kept ? formatRupee(base, currencySymbol) : null,
    };
}

/** Tax-exclusive combo: customer pays each comboLinePrice + GST on that amount. */
function customerPaysFromLines(rows: Record<string, unknown>[]): number {
    let paise = 0;
    for (const row of rows) {
        const kept = asNumber(row.comboLinePrice);
        paise += toPaise(kept) + toPaise(gstOnExTax(kept, asNumber(row.gstRate)));
    }
    return paise / 100;
}

function offerPriceLabels(
    offer: Record<string, unknown>,
    rows: Record<string, unknown>[],
    currencySymbol: string,
    taxLabel: string,
): {
    comboPriceLabel: string;
    originalPriceLabel: string;
    saveLabel: string | null;
    customerPaysLabel: string | null;
} {
    const saveAmount = asNumber(offer.discountAmount);
    return {
        comboPriceLabel: formatRupee(asNumber(offer.comboPrice), currencySymbol),
        originalPriceLabel: formatRupee(asNumber(offer.totalOriginalPrice), currencySymbol),
        saveLabel: saveAmount > 0 ? formatRupee(saveAmount, currencySymbol) : null,
        customerPaysLabel: !offerIncludesTax(offer)
            ? `Pays ${formatRupee(customerPaysFromLines(rows), currencySymbol)} incl. ${taxLabel}`
            : null,
    };
}

function mapOffer(
    offer: Record<string, unknown>,
    siteId: string,
    pageProductId: string,
    liveById: Map<string, LiveProduct>,
    getAssetUrl: (siteId: string, assetId: string) => string,
    currencySymbol: string,
    taxLabel: string,
): ComboOfferView {
    const products = Array.isArray(offer.products) ? offer.products : [];
    const rows = products.map((line) => (line && typeof line === 'object' ? (line as Record<string, unknown>) : {}));
    const labels = offerPriceLabels(offer, rows, currencySymbol, taxLabel);
    const productViews = rows.map((row) => {
        const productId = typeof row.productId === 'string' ? row.productId : '';
        const live = productId ? liveById.get(productId) : undefined;
        const snapshotName = typeof row.name === 'string' ? row.name : '';
        const name = live?.name?.trim() || snapshotName;
        const imageId = live?.imageId;
        const prices = productLineLabels(row, currencySymbol);
        return {
            name,
            imageUrl: imageId ? getAssetUrl(siteId, imageId) : null,
            href: live?.slug ? `/products/${encodeURIComponent(live.slug)}` : null,
            priceLabel: prices.priceLabel,
            compareAtLabel: prices.compareAtLabel,
            isCurrent: productId !== '' && productId === pageProductId,
        };
    });

    return {
        _id: String(offer._id ?? ''),
        name: typeof offer.name === 'string' && offer.name.trim() ? offer.name : 'Offer',
        isFeatured: offer.isFeatured === true,
        comboPriceLabel: labels.comboPriceLabel,
        customerPaysLabel: labels.customerPaysLabel,
        originalPriceLabel: labels.originalPriceLabel,
        saveLabel: labels.saveLabel,
        addAllLabel: `Add all ${productViews.length}`,
        showEndCountdown: offer.showEndCountdown === true,
        endsAt: typeof offer.endsAt === 'string' && offer.endsAt.trim() ? offer.endsAt : null,
        products: productViews,
    };
}

/** Detail shape the storefront modal needs to collect options and customisation per product. */
export type ComboOfferDetailProduct = {
    productId: string;
    name: string;
    imageUrl: string | null;
    priceLabel: string;
    compareAtLabel: string | null;
    hasProductOptions: boolean;
    productOptionTitle: string;
    productOptions: Array<{ slug: string; title: string; inStock: boolean; stock: number }>;
    isCustomisable: boolean;
    customisationRequired: boolean;
    customisationLabel: string;
    isDigital: boolean;
};

export type ComboOfferDetail = {
    _id: string;
    name: string;
    comboPriceLabel: string;
    customerPaysLabel: string | null;
    originalPriceLabel: string;
    saveLabel: string | null;
    showEndCountdown: boolean;
    endsAt: string | null;
    products: ComboOfferDetailProduct[];
};

function mapDetailProduct(
    row: Record<string, unknown>,
    siteId: string,
    doc: Record<string, any> | undefined,
    getAssetUrl: (siteId: string, assetId: string) => string,
    prices: { priceLabel: string; compareAtLabel: string | null },
): ComboOfferDetailProduct {
    const productId = typeof row.productId === 'string' ? row.productId : '';
    const options = Array.isArray(doc?.productOptions) ? doc!.productOptions : [];
    const hasProductOptions = doc?.hasProductOptions === true && options.length > 1;
    const imageId = firstImageId(doc?.images);
    const isDigital = doc?.isDigital === true;
    return {
        productId,
        name: (typeof doc?.name === 'string' && doc.name.trim()) ? doc.name : (typeof row.name === 'string' ? row.name : ''),
        imageUrl: imageId ? getAssetUrl(siteId, imageId) : null,
        priceLabel: prices.priceLabel,
        compareAtLabel: prices.compareAtLabel,
        hasProductOptions,
        productOptionTitle: typeof doc?.productOptionTitle === 'string' && doc.productOptionTitle.trim() ? doc.productOptionTitle : 'Size',
        productOptions: hasProductOptions
            ? options.map((opt: any) => ({
                slug: typeof opt?.slug === 'string' ? opt.slug : '',
                title: typeof opt?.title === 'string' ? opt.title : '',
                inStock: opt?.inStock !== false && Number(opt?.stock ?? 0) > 0,
                stock: Number(opt?.stock ?? 0) || 0,
            })).filter((opt: { slug: string }) => opt.slug)
            : [],
        isCustomisable: !isDigital && doc?.isCustomisable === true,
        customisationRequired: !isDigital && doc?.isCustomisable === true && doc?.customisationRequired === true,
        customisationLabel: typeof doc?.customisationLabel === 'string' && doc.customisationLabel.trim() ? doc.customisationLabel : 'Customization Details',
        isDigital,
    };
}

export async function loadComboOfferDetails(
    siteId: string,
    productId: string,
    getAssetUrl: (siteId: string, assetId: string) => string,
    currencySymbol: string,
    taxLabel: string,
): Promise<ComboOfferDetail[]> {
    const docs = await xpressOffers.listActiveComboOffersForProduct(siteId, productId);
    const records = docs as Record<string, unknown>[];
    const productIds = collectProductIds(records);
    const byId = new Map<string, Record<string, any>>();
    if (productIds.length > 0) {
        const products = await getDb()
            .collection('products')
            .find(
                { siteId, _id: { $in: productIds.map((id) => new ObjectId(id)) } },
                {
                    projection: {
                        images: 1,
                        name: 1,
                        hasProductOptions: 1,
                        productOptions: 1,
                        productOptionTitle: 1,
                        isCustomisable: 1,
                        customisationRequired: 1,
                        customisationLabel: 1,
                        isDigital: 1,
                        inStock: 1,
                        minPurchaseQty: 1,
                        minPurchaseQtyEnabled: 1,
                    },
                },
            )
            .toArray();
        for (const doc of products) byId.set(String(doc._id), doc as Record<string, any>);
    }

    const sellable = records.filter(
        (offer) =>
            offerHasComboUnitsLeft(offer) &&
            offerAllMembersInStock(offer, (id) => {
                const doc = byId.get(id);
                return doc != null && isProductInStock(doc);
            }),
    );

    return sellable.map((offer) => {
        const products = Array.isArray(offer.products) ? offer.products : [];
        const rows = products.map((line) => (line && typeof line === 'object' ? (line as Record<string, unknown>) : {}));
        const labels = offerPriceLabels(offer, rows, currencySymbol, taxLabel);
        return {
            _id: String(offer._id ?? ''),
            name: typeof offer.name === 'string' && offer.name.trim() ? offer.name : 'Offer',
            comboPriceLabel: labels.comboPriceLabel,
            customerPaysLabel: labels.customerPaysLabel,
            originalPriceLabel: labels.originalPriceLabel,
            saveLabel: labels.saveLabel,
            showEndCountdown: offer.showEndCountdown === true,
            endsAt: typeof offer.endsAt === 'string' && offer.endsAt.trim() ? offer.endsAt : null,
            products: rows.map((row) => {
                const id = typeof row.productId === 'string' ? row.productId : '';
                return mapDetailProduct(
                    row,
                    siteId,
                    id ? byId.get(id) : undefined,
                    getAssetUrl,
                    productLineLabels(row, currencySymbol),
                );
            }),
        };
    });
}

export async function loadComboOffersForProduct(
    siteId: string,
    productId: string,
    getAssetUrl: (siteId: string, assetId: string) => string,
    currencySymbol: string,
    taxLabel: string,
): Promise<ComboOffersPageData> {
    const docs = await xpressOffers.listActiveComboOffersForProduct(siteId, productId);
    const records = docs as Record<string, unknown>[];
    const { liveById, docsById } = await loadLiveProducts(siteId, collectProductIds(records));
    const sellable = records.filter(
        (offer) =>
            offerHasComboUnitsLeft(offer) &&
            offerAllMembersInStock(offer, (id) => {
                const doc = docsById.get(id);
                return doc != null && isProductInStock(doc);
            }),
    );
    const rows = sellable.map((doc) => mapOffer(doc, siteId, productId, liveById, getAssetUrl, currencySymbol, taxLabel));
    return {
        featured: rows.filter((row) => row.isFeatured),
        more: rows.filter((row) => !row.isFeatured),
    };
}

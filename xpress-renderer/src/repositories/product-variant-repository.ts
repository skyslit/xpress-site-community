import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getAssetUrl } from '../renderer-utils/get-asset-url';

const COLLECTION_NAME = 'productVarients';
const PRODUCTS_COLLECTION = 'products';

export type LinkedOptionsDoc = {
    _id?: unknown;
    siteId?: string;
    options?: {
        optionId?: string;
        label: string;
        showImageAndPrice?: boolean;
        items?: { name: string }[];
    }[];
    mappings?: {
        match?: Record<string, string>;
        productId?: string | null;
        slug?: string;
        productTitle?: string;
        productImageId?: string;
    }[];
};

export type ProcessedVariantItem = {
    label: string;
    productId: string | null;
    isAvailable: boolean;
    /** True when no product is linked for the current selection with this option value (e.g. Blue + 256 GB has no link). UI can show dotted border. */
    noProductForCurrentSelection: boolean;
    imageUrl: string | null;
    productSlug: string | null;
    productTitle: string | null;
    price: number | null;
    selected: boolean;
};

export type ProcessedVariantOption = {
    optionId?: string;
    label: string;
    showImageAndPrice: boolean;
    items: ProcessedVariantItem[];
};

type MappingEntry = NonNullable<LinkedOptionsDoc['mappings']>[number];

/** Same key as backend: optionId ?? (label || name || 'Option'). */
function getOptionKey(opt: { optionId?: string; label?: string; name?: string } | undefined): string {
    if (!opt) return 'Option';
    if (opt.optionId != null && String(opt.optionId).trim() !== '') return String(opt.optionId).trim();
    const label = (opt.label || (opt as { name?: string }).name || '').trim();
    return label || 'Option';
}

function findSuitableMapping(
    matchAccumulator: Record<string, string>,
    mappings: LinkedOptionsDoc['mappings']
): MappingEntry | undefined {
    if (!mappings?.length) return undefined;
    return mappings.find((item) => {
        const itemMatch = item?.match ?? {};
        return Object.keys(matchAccumulator).every(
            (key) => itemMatch[key] === matchAccumulator[key]
        );
    });
}

/** Mappings that have this option value and a linked product. */
function findMappingsForOptionValue(
    optionKey: string,
    itemName: string,
    mappings: LinkedOptionsDoc['mappings']
): MappingEntry[] {
    if (!mappings?.length) return [];
    return mappings.filter((m) => {
        const match = m?.match ?? {};
        const hasValue = match[optionKey] === itemName;
        const hasProduct = m?.productId != null && String(m.productId).trim() !== '';
        return hasValue && hasProduct;
    });
}

/** Prefer mapping that agrees with baseline on all other keys; else first. */
function chooseMappingForItem(
    candidates: MappingEntry[],
    optionKey: string,
    otherOptionKeys: string[],
    matchBaseline: Record<string, string>
): MappingEntry | undefined {
    if (candidates.length === 0) return undefined;
    const preferred = candidates.find((m) => {
        const match = m?.match ?? {};
        return otherOptionKeys.every((key) => match[key] === matchBaseline[key]);
    });
    return preferred ?? candidates[0];
}

/**
 * Load linked-options for a product and return template-ready variant options.
 * Fetches the linked-options doc by productId, then builds options with baseline
 * match (first item per dimension) and per-item productId/isAvailable. Returns
 * null when the product has no linked-options doc.
 */
export async function getProductVariantsForTemplate(
    siteId: string,
    productId: string
): Promise<ProcessedVariantOption[] | null> {
    const doc = (await getDb()
        .collection(COLLECTION_NAME)
        .findOne({
            siteId: String(siteId),
            'mappings.productId': productId,
        })) as LinkedOptionsDoc | null;

    if (!doc) return null;

    const options = doc?.options ?? [];
    const mappings = doc?.mappings ?? [];
    if (options.length === 0) return [];

    const siteIdStr = String(siteId);
    const currentProductIdStr = String(productId);
    const productIdsFromMappings = [...new Set(
        (mappings ?? [])
            .map((m) => m?.productId)
            .filter((id): id is string => id != null && String(id).trim() !== '')
            .map((id) => String(id))
    )] as string[];
    const priceMap = new Map<string, number | null>();
    const imageMap = new Map<string, string | null>();
    const slugMap = new Map<string, string | null>();
    if (productIdsFromMappings.length > 0) {
        const objectIds = productIdsFromMappings
            .filter((id) => ObjectId.isValid(id))
            .map((id) => ObjectId.createFromHexString(id));
        if (objectIds.length > 0) {
            const products = await getDb()
                .collection(PRODUCTS_COLLECTION)
                .find(
                    { _id: { $in: objectIds }, siteId: siteIdStr },
                    { projection: { price: 1, images: 1, slug: 1 } }
                )
                .toArray();
            for (const p of products) {
                const idStr = p?._id?.toString?.() ?? String(p?._id);
                const price = p?.price != null ? Number(p.price) : null;
                priceMap.set(idStr, Number.isFinite(price) ? price : null);
                const firstImageId = Array.isArray(p?.images) && p.images[0] != null ? p.images[0] : null;
                const imageUrl = firstImageId != null && siteIdStr ? getAssetUrl(siteIdStr, String(firstImageId)) : null;
                imageMap.set(idStr, imageUrl);
                const slug = p?.slug != null && String(p.slug).trim() !== '' ? String(p.slug).trim() : null;
                slugMap.set(idStr, slug);
            }
        }
    }

    const baselineMatch: Record<string, string> = {};
    for (const opt of options) {
        const key = getOptionKey(opt);
        baselineMatch[key] = opt?.items?.[0]?.name ?? '';
    }
    const currentMapping = mappings.find(
        (m) => m?.productId != null && String(m.productId) === currentProductIdStr
    );
    const currentMatch: Record<string, string> = currentMapping?.match ? { ...currentMapping.match } : {};
    const matchBaseline = Object.keys(currentMatch).length > 0 ? currentMatch : baselineMatch;

    const allOptionKeys = options.map((o) => getOptionKey(o));
    const result: ProcessedVariantOption[] = [];

    for (const option of options) {
        const optionKey = getOptionKey(option);
        const optionLabel = option?.label ?? '';
        const items = option?.items ?? [];
        const otherOptionKeys = allOptionKeys.filter((k) => k !== optionKey);

        const itemsProcessed: ProcessedVariantItem[] = [];

        for (const item of items) {
            const itemName = item?.name ?? '';
            const candidates = findMappingsForOptionValue(optionKey, itemName, mappings);
            const isAvailable = candidates.length > 0;
            const matchForCurrent = { ...matchBaseline, [optionKey]: itemName };
            const mappingForCurrent = findSuitableMapping(matchForCurrent, mappings);
            const hasProductForCurrent =
                mappingForCurrent?.productId != null &&
                String(mappingForCurrent.productId).trim() !== '';
            const noProductForCurrentSelection = !hasProductForCurrent;

            const chosenMapping = chooseMappingForItem(
                candidates,
                optionKey,
                otherOptionKeys,
                matchBaseline
            );

            const linkedProductId =
                chosenMapping?.productId != null && String(chosenMapping.productId).trim() !== ''
                    ? String(chosenMapping.productId)
                    : null;
            /** Selected = this option value is the one in the current product's variant combination (only one per option). */
            const selected = currentMatch[optionKey] === itemName;
            const imageUrl = linkedProductId ? imageMap.get(linkedProductId) ?? null : null;
            const productSlug = linkedProductId ? (slugMap.get(linkedProductId) ?? null) : null;
            const productTitle = chosenMapping?.productTitle != null ? String(chosenMapping.productTitle) : null;
            const price = linkedProductId ? priceMap.get(linkedProductId) ?? null : null;

            itemsProcessed.push({
                label: itemName,
                productId: linkedProductId,
                isAvailable,
                noProductForCurrentSelection,
                imageUrl,
                productSlug,
                productTitle,
                price,
                selected,
            });
        }

        result.push({
            ...(option?.optionId ? { optionId: option.optionId } : {}),
            label: optionLabel,
            showImageAndPrice: option?.showImageAndPrice !== false,
            items: itemsProcessed,
        });
    }

    return result;
}

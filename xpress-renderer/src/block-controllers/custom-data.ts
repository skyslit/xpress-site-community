import { enrichButtonAction } from './button-action-enricher';
import { resolveResponsiveImage } from '../renderer-utils/responsive-image';
import { logCaught } from '../lib/story-log';
import * as productRepository from '../repositories/product-repository';
import * as categoryRepository from '../repositories/category-repository';

const MAX_COLLECTION_LIMIT = 40;

type OverrideField = {
    key?: unknown;
    type?: unknown;
    under?: unknown;
    limit?: unknown;
};

function collectionLimit(field: OverrideField): number {
    const limit = field.limit;
    if (typeof limit === 'number' && Number.isInteger(limit) && limit >= 1 && limit <= MAX_COLLECTION_LIMIT) {
        return limit;
    }
    return MAX_COLLECTION_LIMIT;
}

function idList(value: unknown, limit: number): string[] {
    if (!Array.isArray(value)) {
        return [];
    }
    const ids: string[] = [];
    for (const id of value) {
        if (typeof id !== 'string' || !id || ids.length >= limit) {
            continue;
        }
        ids.push(id);
    }
    return ids;
}

function listName(field: OverrideField | null | undefined): string | undefined {
    if (!field || typeof field.under !== 'string' || !field.under) {
        return undefined;
    }
    return field.under;
}

export function parseOverrideExistingBlocks(raw: string): Record<string, OverrideField[]> | null {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text || text.startsWith('Template not found')) {
        return null;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return null;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
    }

    const overrides = (parsed as { overrideExistingBlocks?: unknown }).overrideExistingBlocks;
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
        return null;
    }

    return overrides as Record<string, OverrideField[]>;
}

async function bindCustomBag(
    custom: any,
    fields: OverrideField[],
    siteId: string,
    blockType: string,
): Promise<void> {
    if (!custom || typeof custom !== 'object' || Array.isArray(custom)) {
        return;
    }

    for (const field of fields) {
        if (!field || typeof field.key !== 'string' || !field.key) {
            continue;
        }

        if (field.type === 'products' || field.type === 'categories') {
            const ids = idList(custom[field.key], collectionLimit(field));
            try {
                if (field.type === 'products') {
                    custom[`${field.key}Products`] = await productRepository.findByIds(ids, siteId);
                } else {
                    custom[`${field.key}Categories`] = await categoryRepository.findByIds(ids, siteId);
                }
            } catch (error) {
                logCaught('Custom collection failed', error, { blockType, field: field.key }, { siteId });
            }
            continue;
        }

        if (field.type === 'image') {
            custom[`${field.key}Srcs`] = resolveResponsiveImage(siteId, {
                imageId: custom[field.key],
                imageId_tab: custom[`${field.key}_tab`],
                imageId_mobile: custom[`${field.key}_mobile`],
            });
            continue;
        }

        if (field.type !== 'button') {
            continue;
        }

        const action = custom[`${field.key}_action`];
        if (!action || typeof action !== 'object') {
            continue;
        }

        try {
            await enrichButtonAction(action, siteId);
        } catch (error) {
            logCaught('Custom button link failed', error, { blockType, field: field.key }, { siteId });
        }
    }
}

export async function bindCustomBlockData(
    block: any,
    siteId: string,
    overrides: Record<string, OverrideField[]> | null,
): Promise<void> {
    if (!overrides || !block?.data || typeof block.type !== 'string') {
        return;
    }

    const fields = overrides[block.type];
    if (!Array.isArray(fields) || fields.length === 0) {
        return;
    }

    const blockFields: OverrideField[] = [];
    const byList = new Map<string, OverrideField[]>();
    for (const field of fields) {
        const under = listName(field);
        if (!under) {
            blockFields.push(field);
            continue;
        }
        const group = byList.get(under);
        if (group) {
            group.push(field);
        } else {
            byList.set(under, [field]);
        }
    }

    await bindCustomBag(block.data.customData, blockFields, siteId, block.type);

    for (const [under, itemFields] of byList) {
        const list = block.data[under];
        if (!Array.isArray(list)) {
            continue;
        }
        for (const item of list) {
            if (!item || typeof item !== 'object') {
                continue;
            }
            await bindCustomBag(item.customData, itemFields, siteId, block.type);
        }
    }
}

function parseManifestDocument(raw: string): { slug: string; newBlocks: Record<string, { fields?: OverrideField[] }> } | null {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text || text.startsWith('Template not found')) {
        return null;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
    }
    const record = parsed as { slug?: unknown; newBlocks?: unknown };
    if (typeof record.slug !== 'string' || !record.slug) {
        return null;
    }
    const newBlocks = record.newBlocks && typeof record.newBlocks === 'object' && !Array.isArray(record.newBlocks)
        ? record.newBlocks as Record<string, { fields?: OverrideField[] }>
        : {};
    return { slug: record.slug, newBlocks };
}

export async function bindCustomBlocks(
    blocks: any[] | null | undefined,
    siteId: string,
    manifestRaw: string,
): Promise<void> {
    if (!blocks?.length) {
        return;
    }

    const overrides = parseOverrideExistingBlocks(manifestRaw);
    const manifest = parseManifestDocument(manifestRaw);

    for (const block of blocks) {
        if (block?.type === 'template-block') {
            const declaredSlug = block?.data?.templateSlug;
            const blockKey = block?.data?.blockKey;
            if (!manifest || declaredSlug !== manifest.slug || typeof blockKey !== 'string') {
                continue;
            }
            const fields = manifest.newBlocks[blockKey]?.fields;
            if (!Array.isArray(fields) || fields.length === 0) {
                continue;
            }
            await bindCustomBlockData(block, siteId, { 'template-block': fields });
            continue;
        }
        if (overrides) {
            await bindCustomBlockData(block, siteId, overrides);
        }
    }
}

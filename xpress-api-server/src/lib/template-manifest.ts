export const FIELD_TYPES = ['title', 'subtitle', 'paragraph', 'color', 'date', 'image', 'button', 'products', 'categories'] as const;

export const MAX_COLLECTION_LIMIT = 40;

export type OverrideFieldType = (typeof FIELD_TYPES)[number];

export type OverrideField = {
    key: string;
    label: string;
    type: OverrideFieldType;
    under?: string;
    limit?: number;
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BLOCK_TYPE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const AUTHOR_KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9]{0,40}$/;
const UNDER_PATTERN = /^[a-z][a-zA-Z0-9]{0,40}$/;
const MAX_FIELDS_PER_BLOCK = 40;
const MAX_NEW_BLOCKS = 40;
const MAX_LABEL_LENGTH = 80;
const MAX_DESCRIPTION_LENGTH = 200;
const NEW_BLOCK_UNDER = 'items';
const FIELD_PROPERTIES = new Set(['key', 'label', 'type', 'under', 'limit']);
const NEW_BLOCK_PROPERTIES = new Set(['name', 'description', 'fields']);

export const RESERVED_BLOCK_KEYS = new Set([
    'template-block',
    'hero',
    'hero-carousal',
    'featured-categories',
    'featured-products',
    'simple-grid-collage',
    'full-width-spotlight',
    'split-spotlight',
    'side-by-side-spotlight',
    'simple-category-bubbles',
    'simple-statement',
    'simple-title-description',
    'split-info-section',
    'focused-testimonial',
    'logo-carousal',
    'faq-section',
    'infinite-scrolling-text',
    'classic-event-countdown',
    'modern-event-countdown',
    'product-reviews',
]);

export class TemplateManifestError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TemplateManifestError';
    }
}

function isFieldType(value: string): value is OverrideFieldType {
    return (FIELD_TYPES as readonly string[]).includes(value);
}

function authorKey(key: string, slug: string): string | null {
    const prefix = `${slug}:`;
    const raw = key.startsWith(prefix) ? key.slice(prefix.length) : key;
    if (!AUTHOR_KEY_PATTERN.test(raw)) {
        return null;
    }
    return raw;
}

export function storedFieldKey(key: string, slug: string): string {
    const author = authorKey(key, slug);
    return `${slug}:${author ?? key}`;
}

function validateField(
    field: unknown,
    where: string,
    slug: string,
    seen: Set<string>,
    underMode: 'any' | 'items',
): string | null {
    if (!field || typeof field !== 'object' || Array.isArray(field)) {
        return `${where} must be an object`;
    }
    const record = field as Record<string, unknown>;
    for (const property of Object.keys(record)) {
        if (!FIELD_PROPERTIES.has(property)) {
            return `${where} has unknown property "${property}"`;
        }
    }
    if (typeof record.key !== 'string' || !authorKey(record.key, slug)) {
        return `${where}.key must be a camelCase identifier`;
    }
    let under = '';
    if (record.under !== undefined) {
        if (underMode === 'items') {
            if (record.under !== NEW_BLOCK_UNDER) {
                return `${where}.under must be ${NEW_BLOCK_UNDER}`;
            }
            under = NEW_BLOCK_UNDER;
        } else if (typeof record.under !== 'string' || !UNDER_PATTERN.test(record.under)) {
            return `${where}.under must be a short identifier such as slides or items`;
        } else {
            under = record.under;
        }
    }
    const storedKey = storedFieldKey(record.key, slug);
    const identity = `${storedKey}\0${under}`;
    if (seen.has(identity)) {
        return under
            ? `${where}.key duplicates ${authorKey(record.key, slug)} under ${under}`
            : `${where}.key duplicates ${authorKey(record.key, slug)}`;
    }
    seen.add(identity);
    if (typeof record.label !== 'string' || record.label.trim().length === 0 || record.label.trim().length > MAX_LABEL_LENGTH) {
        return `${where}.label must be 1 to ${MAX_LABEL_LENGTH} characters`;
    }
    if (typeof record.type !== 'string' || !isFieldType(record.type)) {
        return `${where}.type must be one of ${FIELD_TYPES.join(', ')}`;
    }
    const collectionType = record.type === 'products' || record.type === 'categories';
    if (record.limit !== undefined) {
        if (!collectionType) {
            return `${where}.limit is only allowed on products and categories`;
        }
        if (
            typeof record.limit !== 'number'
            || !Number.isInteger(record.limit)
            || record.limit < 1
            || record.limit > MAX_COLLECTION_LIMIT
        ) {
            return `${where}.limit must be an integer from 1 to ${MAX_COLLECTION_LIMIT}`;
        }
    }
    return null;
}

function prefixFieldKeys(fields: unknown, slug: string): boolean {
    if (!Array.isArray(fields)) {
        return false;
    }
    let changed = false;
    for (const field of fields) {
        if (!field || typeof field !== 'object' || Array.isArray(field)) {
            continue;
        }
        const record = field as { key?: unknown };
        if (typeof record.key !== 'string') {
            continue;
        }
        const nextKey = storedFieldKey(record.key, slug);
        if (record.key !== nextKey) {
            record.key = nextKey;
            changed = true;
        }
    }
    return changed;
}

export function validateOverrideExistingBlocks(value: unknown, slug: string): string | null {
    if (value === undefined) {
        return null;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return 'overrideExistingBlocks must be an object';
    }

    const blocks = value as Record<string, unknown>;
    for (const blockType of Object.keys(blocks)) {
        if (!BLOCK_TYPE_PATTERN.test(blockType)) {
            return `overrideExistingBlocks.${blockType} is not a valid block type`;
        }
        const fields = blocks[blockType];
        if (!Array.isArray(fields)) {
            return `overrideExistingBlocks.${blockType} must be an array`;
        }
        if (fields.length > MAX_FIELDS_PER_BLOCK) {
            return `overrideExistingBlocks.${blockType} has more than ${MAX_FIELDS_PER_BLOCK} fields`;
        }

        const seen = new Set<string>();
        for (let index = 0; index < fields.length; index += 1) {
            const fieldError = validateField(
                fields[index],
                `overrideExistingBlocks.${blockType}[${index}]`,
                slug,
                seen,
                'any',
            );
            if (fieldError) {
                return fieldError;
            }
        }
    }

    return null;
}

export function validateNewBlocks(value: unknown, slug: string): string | null {
    if (value === undefined) {
        return null;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return 'newBlocks must be an object';
    }

    const blocks = value as Record<string, unknown>;
    const keys = Object.keys(blocks);
    if (keys.length > MAX_NEW_BLOCKS) {
        return `newBlocks has more than ${MAX_NEW_BLOCKS} blocks`;
    }

    for (const blockKey of keys) {
        const where = `newBlocks.${blockKey}`;
        if (!BLOCK_TYPE_PATTERN.test(blockKey)) {
            return `${where} is not a valid block key`;
        }
        if (RESERVED_BLOCK_KEYS.has(blockKey)) {
            return `${where} uses a built-in block name`;
        }
        const block = blocks[blockKey];
        if (!block || typeof block !== 'object' || Array.isArray(block)) {
            return `${where} must be an object`;
        }
        const record = block as Record<string, unknown>;
        for (const property of Object.keys(record)) {
            if (!NEW_BLOCK_PROPERTIES.has(property)) {
                return `${where} has unknown property "${property}"`;
            }
        }
        if (typeof record.name !== 'string' || record.name.trim().length === 0 || record.name.trim().length > MAX_LABEL_LENGTH) {
            return `${where}.name must be 1 to ${MAX_LABEL_LENGTH} characters`;
        }
        if (record.description !== undefined) {
            if (typeof record.description !== 'string' || record.description.trim().length > MAX_DESCRIPTION_LENGTH) {
                return `${where}.description must be at most ${MAX_DESCRIPTION_LENGTH} characters`;
            }
        }
        if (!Array.isArray(record.fields)) {
            return `${where}.fields must be an array`;
        }
        if (record.fields.length > MAX_FIELDS_PER_BLOCK) {
            return `${where}.fields has more than ${MAX_FIELDS_PER_BLOCK} fields`;
        }
        const seen = new Set<string>();
        for (let index = 0; index < record.fields.length; index += 1) {
            const fieldError = validateField(
                record.fields[index],
                `${where}.fields[${index}]`,
                slug,
                seen,
                'items',
            );
            if (fieldError) {
                return fieldError;
            }
        }
    }

    return null;
}

export function prepareUploadedManifest(raw: string): { error: string | null; body: string; changed: boolean } {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return { error: 'template.json is not valid JSON', body: raw, changed: false };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { error: 'template.json must be a JSON object', body: raw, changed: false };
    }

    const manifest = parsed as Record<string, unknown>;
    if (typeof manifest.slug !== 'string' || !SLUG_PATTERN.test(manifest.slug)) {
        return { error: 'slug must be a kebab-case value such as welcome-email', body: raw, changed: false };
    }

    const schemaError = validateOverrideExistingBlocks(manifest.overrideExistingBlocks, manifest.slug)
        || validateNewBlocks(manifest.newBlocks, manifest.slug);
    if (schemaError) {
        return { error: schemaError, body: raw, changed: false };
    }

    let changed = false;
    const blocks = manifest.overrideExistingBlocks;
    if (blocks && typeof blocks === 'object' && !Array.isArray(blocks)) {
        for (const fields of Object.values(blocks as Record<string, unknown>)) {
            if (prefixFieldKeys(fields, manifest.slug)) {
                changed = true;
            }
        }
    }

    const newBlocks = manifest.newBlocks;
    if (newBlocks && typeof newBlocks === 'object' && !Array.isArray(newBlocks)) {
        for (const block of Object.values(newBlocks as Record<string, unknown>)) {
            if (!block || typeof block !== 'object' || Array.isArray(block)) {
                continue;
            }
            if (prefixFieldKeys((block as { fields?: unknown }).fields, manifest.slug)) {
                changed = true;
            }
        }
    }

    if (!changed) {
        return { error: null, body: raw, changed: false };
    }

    return {
        error: null,
        body: `${JSON.stringify(manifest, null, 4)}\n`,
        changed: true,
    };
}

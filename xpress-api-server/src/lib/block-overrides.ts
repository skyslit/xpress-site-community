import { ObjectId } from 'mongodb';
import { getDb } from '../db';
import { getTemplateBranchFileText } from '../do-storage';
import { BUILTIN_TEMPLATE_IDS } from '../services/site-template/schemas';
import {
    FIELD_TYPES,
    type OverrideField,
    type OverrideFieldType,
} from './template-manifest';

const BRANCHES = ['preview', 'test', 'production'] as const;

export type BlockOverrideSection = {
    slug: string;
    name: string;
    fields: OverrideField[];
};

export type CustomBlockSummary = {
    key: string;
    name: string;
    description: string;
    hasItems: boolean;
};

export type CustomBlockCatalogueSection = {
    slug: string;
    name: string;
    blocks: CustomBlockSummary[];
};

type TemplateRef = {
    slug: string;
    name: string;
};

type StoredNewBlock = {
    name: string;
    description: string;
    fields: OverrideField[];
};

function isFieldType(value: string): value is OverrideFieldType {
    return (FIELD_TYPES as readonly string[]).includes(value);
}

function collectionLimit(value: unknown): number | undefined {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        return undefined;
    }
    return value;
}

function readStoredFields(manifest: unknown, blockType: string): OverrideField[] | null {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
        return null;
    }
    const overrides = (manifest as { overrideExistingBlocks?: unknown }).overrideExistingBlocks;
    if (overrides == null) {
        return [];
    }
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
        return null;
    }
    const fields = (overrides as Record<string, unknown>)[blockType];
    if (fields == null) {
        return [];
    }
    if (!Array.isArray(fields)) {
        return null;
    }

    const parsed: OverrideField[] = [];
    for (const field of fields) {
        if (!field || typeof field !== 'object' || Array.isArray(field)) {
            return null;
        }
        const record = field as { key?: unknown; label?: unknown; type?: unknown; under?: unknown; limit?: unknown };
        if (typeof record.key !== 'string' || typeof record.label !== 'string' || typeof record.type !== 'string') {
            return null;
        }
        if (!isFieldType(record.type)) {
            return null;
        }
        if (record.under !== undefined && typeof record.under !== 'string') {
            return null;
        }
        const limit = collectionLimit(record.limit);
        if (record.limit !== undefined && (limit == null || (record.type !== 'products' && record.type !== 'categories'))) {
            return null;
        }
        const next: OverrideField = {
            key: record.key,
            label: record.label,
            type: record.type,
        };
        if (typeof record.under === 'string' && record.under) {
            next.under = record.under;
        }
        if (limit != null) {
            next.limit = limit;
        }
        parsed.push(next);
    }
    return parsed;
}

async function fieldsForTemplate(slug: string, blockType: string): Promise<OverrideField[]> {
    const ordered: OverrideField[] = [];
    const seen = new Set<string>();

    for (const branch of BRANCHES) {
        const raw = await getTemplateBranchFileText(slug, branch, 'template.json');
        if (raw == null) {
            continue;
        }
        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch {
            continue;
        }
        const fields = readStoredFields(parsed, blockType);
        if (!fields) {
            continue;
        }
        for (const field of fields) {
            const identity = `${field.key}\0${field.under || ''}`;
            if (seen.has(identity)) {
                continue;
            }
            seen.add(identity);
            ordered.push(field);
        }
    }

    return ordered;
}

function readField(field: unknown): OverrideField | null {
    if (!field || typeof field !== 'object' || Array.isArray(field)) {
        return null;
    }
    const record = field as { key?: unknown; label?: unknown; type?: unknown; under?: unknown; limit?: unknown };
    if (typeof record.key !== 'string' || typeof record.label !== 'string' || typeof record.type !== 'string') {
        return null;
    }
    if (!isFieldType(record.type)) {
        return null;
    }
    if (record.under !== undefined && typeof record.under !== 'string') {
        return null;
    }
    const limit = collectionLimit(record.limit);
    if (record.limit !== undefined && (limit == null || (record.type !== 'products' && record.type !== 'categories'))) {
        return null;
    }
    const next: OverrideField = {
        key: record.key,
        label: record.label,
        type: record.type,
    };
    if (typeof record.under === 'string' && record.under) {
        next.under = record.under;
    }
    if (limit != null) {
        next.limit = limit;
    }
    return next;
}

function readNewBlockMap(manifest: unknown): Record<string, StoredNewBlock> | null {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
        return null;
    }
    const blocks = (manifest as { newBlocks?: unknown }).newBlocks;
    if (blocks == null) {
        return {};
    }
    if (!blocks || typeof blocks !== 'object' || Array.isArray(blocks)) {
        return null;
    }

    const parsed: Record<string, StoredNewBlock> = {};
    for (const [key, value] of Object.entries(blocks as Record<string, unknown>)) {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return null;
        }
        const record = value as { name?: unknown; description?: unknown; fields?: unknown };
        if (typeof record.name !== 'string' || !record.name.trim() || !Array.isArray(record.fields)) {
            return null;
        }
        const fields: OverrideField[] = [];
        for (const field of record.fields) {
            const next = readField(field);
            if (!next) {
                return null;
            }
            fields.push(next);
        }
        parsed[key] = {
            name: record.name.trim(),
            description: typeof record.description === 'string' ? record.description.trim() : '',
            fields,
        };
    }
    return parsed;
}

async function newBlocksForTemplate(slug: string): Promise<Record<string, StoredNewBlock>> {
    const merged: Record<string, StoredNewBlock> = {};
    for (const branch of BRANCHES) {
        const raw = await getTemplateBranchFileText(slug, branch, 'template.json');
        if (raw == null) {
            continue;
        }
        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch {
            continue;
        }
        const blocks = readNewBlockMap(parsed);
        if (!blocks) {
            continue;
        }
        for (const [key, block] of Object.entries(blocks)) {
            if (merged[key]) {
                continue;
            }
            merged[key] = block;
        }
    }
    return merged;
}

function templateName(doc: unknown): string {
    const record = doc && typeof doc === 'object' ? doc as { slug?: unknown; name?: unknown } : {};
    if (typeof record.name === 'string' && record.name.trim()) {
        return record.name.trim();
    }
    return typeof record.slug === 'string' ? record.slug : '';
}

async function accessibleTemplates(siteId: string): Promise<TemplateRef[]> {
    const site = await getDb().collection('sites').findOne(
        { _id: new ObjectId(siteId) },
        { projection: { 'site.meta.templateId': 1 } },
    );
    const selectedRaw = site?.site?.meta?.templateId;
    const selectedSlug = typeof selectedRaw === 'string' && selectedRaw.trim() ? selectedRaw.trim() : null;
    const builtin = new Set<string>(BUILTIN_TEMPLATE_IDS);

    const owned = await getDb().collection('user_templates')
        .find({ siteId }, { projection: { slug: 1, name: 1 } })
        .toArray();

    const bySlug = new Map<string, TemplateRef>();
    for (const doc of owned) {
        if (typeof doc.slug !== 'string' || !doc.slug.trim() || builtin.has(doc.slug)) {
            continue;
        }
        bySlug.set(doc.slug, { slug: doc.slug, name: templateName(doc) });
    }

    if (selectedSlug && !builtin.has(selectedSlug) && !bySlug.has(selectedSlug)) {
        const extra = await getDb().collection('user_templates').findOne(
            {
                slug: selectedSlug,
                $or: [{ siteId }, { access: 'public' }],
            },
            { projection: { slug: 1, name: 1 } },
        );
        if (extra && typeof extra.slug === 'string' && extra.slug.trim()) {
            bySlug.set(extra.slug, { slug: extra.slug, name: templateName(extra) });
        }
    }

    const rest = [...bySlug.values()].filter((template) => template.slug !== selectedSlug);
    rest.sort((a, b) => a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));
    const selected = selectedSlug ? bySlug.get(selectedSlug) : undefined;
    return selected ? [selected, ...rest] : rest;
}

export async function getCombinedBlockOverrides(
    siteId: string,
    blockType: string,
): Promise<BlockOverrideSection[]> {
    const templates = await accessibleTemplates(siteId);

    const sections = await Promise.all(templates.map(async (template) => ({
        slug: template.slug,
        name: template.name,
        fields: await fieldsForTemplate(template.slug, blockType),
    })));

    return sections.filter((section) => section.fields.length > 0);
}

export async function getCustomBlockCatalogue(siteId: string): Promise<CustomBlockCatalogueSection[]> {
    const templates = await accessibleTemplates(siteId);
    const sections = await Promise.all(templates.map(async (template) => {
        const blocks = await newBlocksForTemplate(template.slug);
        const summaries = Object.entries(blocks)
            .map(([key, block]) => ({
                key,
                name: block.name,
                description: block.description,
                hasItems: block.fields.some((field) => field.under === 'items'),
            }))
            .sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
        return {
            slug: template.slug,
            name: template.name,
            blocks: summaries,
        };
    }));
    return sections.filter((section) => section.blocks.length > 0);
}

export async function getCustomBlockFields(
    siteId: string,
    templateSlug: string,
    blockKey: string,
): Promise<BlockOverrideSection | null> {
    const templates = await accessibleTemplates(siteId);
    const template = templates.find((entry) => entry.slug === templateSlug);
    if (!template) {
        return null;
    }
    const blocks = await newBlocksForTemplate(template.slug);
    const block = blocks[blockKey];
    if (!block) {
        return null;
    }
    return {
        slug: template.slug,
        name: template.name,
        fields: block.fields,
    };
}

import { posix } from 'node:path';
import { getTemplateStorage, isStorageNotFoundError as isNotFoundError } from './lib/storage';
import { readRawCache, rememberTemplateFile, templateFileCacheKey } from './lib/redis';

const CACHED_TEMPLATE_BRANCHES = new Set(['test', 'production', 'preview']);

export function templateFileKey(slug: string, branch: string, relativePath: string): string {
    const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    return posix.join('templates', slug, branch, normalized);
}

export async function getTemplateFileFromSpaces(
    slug: string,
    branch: string,
    relativePath: string,
): Promise<string | null> {
    return getTemplateStorage().getText(templateFileKey(slug, branch, relativePath));
}

export async function tryGetTemplateFileFromSpaces(
    slug: string,
    branch: string,
    relativePath: string,
): Promise<string | null> {
    try {
        return await getTemplateFileFromSpaces(slug, branch, relativePath);
    } catch (error) {
        if (isNotFoundError(error)) {
            return null;
        }
        throw error;
    }
}

export async function getCachedTemplateFile(
    slug: string,
    branch: string,
    relativePath: string,
): Promise<string | null> {
    if (!CACHED_TEMPLATE_BRANCHES.has(branch)) {
        return tryGetTemplateFileFromSpaces(slug, branch, relativePath);
    }

    const cached = await readRawCache(templateFileCacheKey(slug, branch, relativePath));
    if (typeof cached === 'string') {
        return cached;
    }

    const content = await tryGetTemplateFileFromSpaces(slug, branch, relativePath);
    if (content !== null && cached === null) {
        await rememberTemplateFile(slug, branch, relativePath, content);
    }
    return content;
}

import { readdir, readFile } from 'node:fs/promises';
import { join, posix, relative, resolve, sep } from 'node:path';
import { xpressSecurity } from '@skyslit/xpress-defense';

const TEMPLATE_FILE_CACHE_TTL_SECONDS = 10 * 60;

function templateFileCacheKey(slug: string, branch: string, relativePath: string): string {
    return `template-file:${slug}:${branch}:${relativePath}`;
}

function templateFileIndexKey(slug: string, branch: string): string {
    return `template-file-index:${slug}:${branch}`;
}

function asStrings(members: Iterable<string | Buffer>): string[] {
    return Array.from(members, (member) => typeof member === 'string' ? member : member.toString());
}

async function listTemplateFiles(root: string): Promise<string[]> {
    const files: string[] = [];
    const rootResolved = resolve(root);

    const walk = async (dir: string) => {
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            const absolutePath = join(dir, entry.name);
            if (!resolve(absolutePath).startsWith(rootResolved + sep) && resolve(absolutePath) !== rootResolved) {
                continue;
            }
            if (entry.isDirectory()) {
                await walk(absolutePath);
                continue;
            }
            if (entry.isFile()) {
                files.push(absolutePath);
            }
        }
    };

    await walk(root);
    return files;
}

export async function readTemplateDirectory(root: string): Promise<{ relativePath: string; content: string }[]> {
    const files: { relativePath: string; content: string }[] = [];
    for (const absolutePath of await listTemplateFiles(root)) {
        const relativePath = relative(root, absolutePath).split(sep).join(posix.sep);
        if (!relativePath || relativePath.endsWith('.tgz')) {
            continue;
        }
        files.push({
            relativePath,
            content: await readFile(absolutePath, 'utf8'),
        });
    }
    return files;
}

export async function replaceTemplateBranchCache(
    slug: string,
    branch: string,
    files: { relativePath: string; content: string }[],
): Promise<void> {
    try {
        const redis = await xpressSecurity.getRedisClient();
        const indexKey = templateFileIndexKey(slug, branch);
        const previous = asStrings(await redis.sMembers(indexKey));
        const nextPaths = new Set(files.map((file) => file.relativePath));
        const staleKeys = previous
            .filter((relativePath) => !nextPaths.has(relativePath))
            .map((relativePath) => templateFileCacheKey(slug, branch, relativePath));

        if (staleKeys.length > 0) {
            await redis.del(staleKeys);
        }

        const transaction = redis.multi();
        transaction.del(indexKey);
        for (const file of files) {
            transaction.set(templateFileCacheKey(slug, branch, file.relativePath), file.content, {
                EX: TEMPLATE_FILE_CACHE_TTL_SECONDS,
            });
            transaction.sAdd(indexKey, file.relativePath);
        }
        await transaction.exec();
    } catch (error) {
        console.error('Template cache replace failed', error);
    }
}

export async function setTemplateFileCache(
    slug: string,
    branch: string,
    relativePath: string,
    content: string,
): Promise<void> {
    try {
        const redis = await xpressSecurity.getRedisClient();
        await redis.set(templateFileCacheKey(slug, branch, relativePath), content, {
            EX: TEMPLATE_FILE_CACHE_TTL_SECONDS,
        });
        await redis.sAdd(templateFileIndexKey(slug, branch), relativePath);
    } catch (error) {
        console.error('Template cache write failed', error);
    }
}

export async function deleteTemplateFileCache(
    slug: string,
    branch: string,
    relativePath: string,
): Promise<void> {
    try {
        const redis = await xpressSecurity.getRedisClient();
        await redis.del(templateFileCacheKey(slug, branch, relativePath));
        await redis.sRem(templateFileIndexKey(slug, branch), relativePath);
    } catch (error) {
        console.error('Template cache delete failed', error);
    }
}

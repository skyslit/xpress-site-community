import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, posix, relative, resolve, sep } from 'node:path';
import { getTemplateStorage, isStorageNotFoundError } from './lib/storage';

const CONTENT_TYPES: Record<string, string> = {
    '.css': 'text/css',
    '.gif': 'image/gif',
    '.htm': 'text/html',
    '.html': 'text/html',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.map': 'application/json',
    '.mjs': 'text/javascript',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ttf': 'font/ttf',
    '.txt': 'text/plain',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.xml': 'application/xml',
};

function contentTypeFor(filePath: string): string {
    return CONTENT_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
}

async function listFiles(root: string): Promise<string[]> {
    const files: string[] = [];
    const rootResolved = resolve(root);

    const walk = async (dir: string) => {
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            const abs = join(dir, entry.name);
            if (!resolve(abs).startsWith(rootResolved + sep) && resolve(abs) !== rootResolved) {
                continue;
            }
            if (entry.isDirectory()) {
                await walk(abs);
                continue;
            }
            if (entry.isFile()) {
                files.push(abs);
            }
        }
    };

    await walk(root);
    return files;
}

export async function sha256File(filePath: string): Promise<string> {
    const hash = createHash('sha256');
    hash.update(await readFile(filePath));
    return hash.digest('hex');
}

export async function getDirectoryProfile(localDir: string): Promise<{ fileCount: number; totalSize: number }> {
    const files = await listFiles(localDir);
    let totalSize = 0;
    for (const abs of files) {
        totalSize += (await stat(abs)).size;
    }
    return {
        fileCount: files.length,
        totalSize,
    };
}

export async function uploadDirectoryToTemplateBranch(
    localDir: string,
    slug: string,
    branch: string,
    archivePath?: string,
    archiveSha?: string,
): Promise<number> {
    const storage = getTemplateStorage();
    const prefix = `templates/${slug}/${branch}/`;
    await storage.deletePrefix(prefix);

    const files = await listFiles(localDir);

    for (const abs of files) {
        const relativePath = relative(localDir, abs).split(sep).join(posix.sep);
        await storage.put(`${prefix}${relativePath}`, await readFile(abs), {
            contentType: contentTypeFor(relativePath),
        });
    }

    if (archivePath && archiveSha) {
        await storage.put(`${prefix}${archiveSha}.tgz`, await readFile(archivePath), {
            contentType: 'application/gzip',
        });
    }

    return files.length;
}

export function templateBranchFileKey(slug: string, branch: string, relativePath: string): string {
    return `templates/${slug}/${branch}/${relativePath}`;
}

export async function uploadTemplateBranchFile(
    slug: string,
    branch: string,
    relativePath: string,
    body: Buffer,
): Promise<void> {
    await getTemplateStorage().put(templateBranchFileKey(slug, branch, relativePath), body, {
        contentType: contentTypeFor(relativePath),
    });
}

export async function getTemplateBranchFileText(
    slug: string,
    branch: string,
    relativePath: string,
): Promise<string | null> {
    try {
        return await getTemplateStorage().getText(templateBranchFileKey(slug, branch, relativePath));
    } catch (error) {
        if (isS3NotFoundError(error)) {
            return null;
        }
        throw error;
    }
}

export async function deleteTemplateBranchFile(slug: string, branch: string, relativePath: string): Promise<void> {
    await getTemplateStorage().delete(templateBranchFileKey(slug, branch, relativePath));
}

export function templateBranchArchiveKey(slug: string, branch: string, sha: string): string {
    return `templates/${slug}/${branch}/${sha}.tgz`;
}

/** Kept under its old name for callers; matches S3 and local "not found" errors. */
export function isS3NotFoundError(error: unknown): boolean {
    return isStorageNotFoundError(error);
}

export async function getTemplateBranchArchiveBytes(slug: string, branch: string, sha: string): Promise<Buffer> {
    return getTemplateStorage().getBuffer(templateBranchArchiveKey(slug, branch, sha));
}

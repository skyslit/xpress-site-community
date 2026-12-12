import express from 'express';
import { z } from 'zod';
import { ObjectId } from 'mongodb';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import multer from 'multer';
import { extract } from 'tar';
import { xpressSecurity, xpressQueue } from '@skyslit/xpress-defense';
import { getDb } from '../../db';
import { readTemplateDirectory, replaceTemplateBranchCache, setTemplateFileCache, deleteTemplateFileCache } from '../../template-cache';
import {
    uploadDirectoryToTemplateBranch,
    getDirectoryProfile,
    sha256File,
    getTemplateBranchArchiveBytes,
    isS3NotFoundError,
    uploadTemplateBranchFile,
    deleteTemplateBranchFile,
} from '../../do-storage';
import { getCombinedBlockOverrides, getCustomBlockCatalogue, getCustomBlockFields } from '../../lib/block-overrides';
import { prepareUploadedManifest, TemplateManifestError } from '../../lib/template-manifest';
import { previewEndpointOrigin } from '../../services/site-builder';

const router = express.Router();

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

async function emitPreviewUpdate(siteId: string): Promise<void> {
    const endpoint = (process.env.SOCKET_SERVER_ENDPOINT || '').replace(/\/$/, '');
    if (!endpoint || !siteId) {
        return;
    }

    try {
        const response = await fetch(`${endpoint}/api/v1/events/emit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                room: `editor-preview:${siteId}`,
                event: 'editor-preview-update',
                data: { siteId },
            }),
        });
        if (!response.ok) {
            console.error('Preview refresh emit failed', response.status);
        }
    } catch (error) {
        console.error('Preview refresh emit failed', error);
    }
}

const requireSiteOwner = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['design'] },
])

const createTemplateSchema = z.object({
    name: z.string().trim().min(1, 'Template name is required'),
});

const templateSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const deployQuerySchema = z.object({
    siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
    slug: z.string().regex(templateSlugPattern, 'A valid slug query parameter is required'),
    branch: z.string().min(1, 'A branch query parameter is required'),
});

const archiveQuerySchema = z.object({
    siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
    from: z.string().regex(templateSlugPattern, 'A valid from query parameter is required'),
});

const blockOverridesQuerySchema = z.object({
    siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
    blockType: z.string().regex(templateSlugPattern, 'A valid blockType query parameter is required'),
});

const customBlocksQuerySchema = z.object({
    siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
});

const customBlockFieldsQuerySchema = z.object({
    siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
    templateSlug: z.string().regex(templateSlugPattern, 'A valid templateSlug query parameter is required'),
    blockKey: z.string().regex(templateSlugPattern, 'A valid blockKey query parameter is required'),
});

const previewFileQuerySchema = z.object({
    siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
    slug: z.string().regex(templateSlugPattern, 'A valid slug query parameter is required'),
    path: z.string().min(1, 'A path query parameter is required'),
});

const PROMOTE_VIA_APP_MESSAGE = 'Push to the test branch, then promote it to production via the app.';

const upload = multer({
    dest: tmpdir(),
    limits: {
        fileSize: MAX_ARCHIVE_BYTES,
        files: 1,
    },
});

const previewFileUpload = multer({
    dest: tmpdir(),
    limits: {
        fileSize: MAX_FILE_BYTES,
        files: 1,
    },
});

function acceptPreviewFile(req: express.Request, res: express.Response, next: express.NextFunction) {
    previewFileUpload.single('file')(req, res, (error) => {
        if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: `File exceeds the ${MAX_FILE_BYTES} byte limit` });
        }
        return next(error);
    });
}

function toSlug(name: string): string {
    const slug = name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-');
    return slug || 'template';
}

async function createUniqueTemplateSlug(name: string): Promise<string> {
    const baseSlug = toSlug(name);
    let slug = baseSlug;
    let counter = 1;
    const collection = getDb().collection('user_templates');

    while (await collection.findOne({ slug })) {
        slug = `${baseSlug}-${counter}`;
        counter += 1;
    }

    return slug;
}

function parseSiteId(req: express.Request): string | null {
    const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : '';
    if (!ObjectId.isValid(siteId) || siteId.length !== 24) {
        return null;
    }
    return siteId;
}

type BranchProfile = {
    fileCount: number;
    totalSize: number;
    sha: string;
    lastDeployJobId?: string;
    testSuccess?: boolean;
    errorLogs?: string[];
    reportUrl?: string;
    entitlements?: string[];
};

function mapBranchProfile(value: unknown): BranchProfile | null {
    if (!value || typeof value !== 'object') {
        return null;
    }
    const profile = value as {
        fileCount?: unknown;
        totalSize?: unknown;
        sha?: unknown;
        lastDeployJobId?: unknown;
        testSuccess?: unknown;
        errorLogs?: unknown;
        reportUrl?: unknown;
        entitlements?: unknown;
    };
    if (
        typeof profile.fileCount !== 'number' ||
        typeof profile.totalSize !== 'number' ||
        typeof profile.sha !== 'string'
    ) {
        return null;
    }
    const mapped: BranchProfile = {
        fileCount: profile.fileCount,
        totalSize: profile.totalSize,
        sha: profile.sha,
    };
    if (typeof profile.lastDeployJobId === 'string' && profile.lastDeployJobId) {
        mapped.lastDeployJobId = profile.lastDeployJobId;
    }
    if (typeof profile.testSuccess === 'boolean') {
        mapped.testSuccess = profile.testSuccess;
    }
    const errorLogs = mapErrorLogs(profile.errorLogs);
    if (errorLogs.length > 0) {
        mapped.errorLogs = errorLogs;
    }
    if (typeof profile.reportUrl === 'string' && profile.reportUrl) {
        mapped.reportUrl = profile.reportUrl;
    }
    if (Array.isArray(profile.entitlements)) {
        const entitlements = profile.entitlements.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
        if (entitlements.length > 0) {
            mapped.entitlements = entitlements;
        }
    }
    return mapped;
}

function mapErrorLogs(value: unknown): string[] {
    if (Array.isArray(value)) {
        return value.filter((line): line is string => typeof line === 'string');
    }
    if (typeof value === 'string' && value.trim()) {
        return value.split(/\r?\n/);
    }
    return [];
}

function getTestLastDeployJobId(template: { test?: unknown; lastDeployJobId?: unknown } | null | undefined): string {
    if (!template) {
        return '';
    }
    const test = template.test && typeof template.test === 'object'
        ? template.test as { lastDeployJobId?: unknown }
        : null;
    if (test?.lastDeployJobId) {
        return String(test.lastDeployJobId);
    }
    return template.lastDeployJobId ? String(template.lastDeployJobId) : '';
}

function safeTemplateRelativePath(input: string): string | null {
    const normalized = input.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!normalized || normalized.includes('\0')) {
        return null;
    }
    const parts = normalized.split('/');
    if (parts.some((part) => !part || part === '.' || part === '..')) {
        return null;
    }
    return parts.join('/');
}

async function rewriteManifestForUpload(workDir: string): Promise<void> {
    const manifestPath = join(workDir, 'template.json');
    let raw: string;
    try {
        raw = await readFile(manifestPath, 'utf8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return;
        }
        throw error;
    }

    const prepared = prepareUploadedManifest(raw);
    if (prepared.error) {
        throw new TemplateManifestError(prepared.error);
    }
    if (prepared.changed) {
        await writeFile(manifestPath, prepared.body);
    }
}

async function publishArchiveToBranch(
    templateId: ObjectId,
    archivePath: string,
    slug: string,
    branch: string,
    setLastDeployedBranch: boolean,
): Promise<{ uploaded: number; profile: { fileCount: number; totalSize: number; sha: string } }> {
    const workDir = await mkdtemp(join(tmpdir(), 'xpress-template-'));
    try {
        await extract({
            file: archivePath,
            cwd: workDir,
        });
        await rewriteManifestForUpload(workDir);

        const sha = await sha256File(archivePath);
        const profile = {
            ...await getDirectoryProfile(workDir),
            sha,
        };
        const uploaded = await uploadDirectoryToTemplateBranch(workDir, slug, branch, archivePath, sha);
        if (branch === 'test' || branch === 'preview') {
            await replaceTemplateBranchCache(slug, branch, await readTemplateDirectory(workDir));
        }
        const setFields: Record<string, unknown> = {
            updatedAt: new Date(),
            [branch]: profile,
        };
        if (setLastDeployedBranch) {
            setFields.lastDeployedBranch = branch;
        }

        await getDb().collection('user_templates').updateOne(
            { _id: templateId },
            { $set: setFields },
        );

        return { uploaded, profile };
    } finally {
        await rm(workDir, { recursive: true, force: true });
    }
}

router.get('/', requireSiteOwner, async (req, res) => {
    try {
        const siteId = parseSiteId(req);
        if (!siteId) {
            return res.status(400).json({ error: 'A valid siteId query parameter is required' });
        }

        const includePublic = req.query.includePublic === 'true';

        const filter = includePublic
            ? {
                $or: [
                    { siteId },
                    {
                        access: 'public',
                        'production.sha': { $type: 'string', $ne: '' },
                    },
                ],
            }
            : { siteId };

        const templates = await getDb().collection('user_templates')
            .find(filter, {
                projection: {
                    siteId: 1,
                    name: 1,
                    slug: 1,
                    createdAt: 1,
                    updatedAt: 1,
                    lastDeployedBranch: 1,
                    preview: 1,
                    test: 1,
                    production: 1,
                },
            })
            .sort({ createdAt: -1 })
            .toArray();

        return res.json({
            templates: templates.map((template) => ({
                _id: String(template._id),
                siteId: template.siteId || siteId,
                name: template.name,
                slug: template.slug || null,
                createdAt: template.createdAt || null,
                updatedAt: template.updatedAt || null,
                lastDeployedBranch: template.lastDeployedBranch || null,
                preview: mapBranchProfile(template.preview),
                test: mapBranchProfile(template.test),
                production: mapBranchProfile(template.production),
            })),
        });
    } catch (error) {
        console.error('List templates error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/block-overrides', requireSiteOwner, async (req, res) => {
    try {
        const query = blockOverridesQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid block overrides query parameters',
            });
        }

        const templates = await getCombinedBlockOverrides(query.data.siteId, query.data.blockType);
        return res.json({
            blockType: query.data.blockType,
            templates,
        });
    } catch (error) {
        console.error('Block overrides error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/custom-blocks', requireSiteOwner, async (req, res) => {
    try {
        const query = customBlocksQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid custom blocks query parameters',
            });
        }

        const templates = await getCustomBlockCatalogue(query.data.siteId);
        return res.json({ templates });
    } catch (error) {
        console.error('Custom blocks error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/custom-block-fields', requireSiteOwner, async (req, res) => {
    try {
        const query = customBlockFieldsQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid custom block fields query parameters',
            });
        }

        const section = await getCustomBlockFields(
            query.data.siteId,
            query.data.templateSlug,
            query.data.blockKey,
        );
        if (!section) {
            return res.status(404).json({ error: 'Custom block not found' });
        }
        return res.json({
            templateSlug: section.slug,
            blockKey: query.data.blockKey,
            templates: [section],
        });
    } catch (error) {
        console.error('Custom block fields error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/archive', requireSiteOwner, async (req, res) => {
    try {
        const query = archiveQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid archive query parameters',
            });
        }

        const { siteId, from } = query.data;
        const template = await getDb().collection('user_templates').findOne({
            siteId,
            slug: from,
        });

        if (!template) {
            return res.status(404).json({ error: 'Template not found for this site' });
        }

        const production = template.production as { sha?: unknown } | undefined;
        const sha = typeof production?.sha === 'string' ? production.sha.trim() : '';
        if (!sha) {
            return res.status(404).json({ error: `Template ${from} has no production archive` });
        }

        const archiveBytes = await getTemplateBranchArchiveBytes(from, 'production', sha);
        res.setHeader('Content-Type', 'application/gzip');
        res.setHeader('Content-Disposition', `attachment; filename="${from}.tgz"`);
        return res.send(archiveBytes);
    } catch (error) {
        if (isS3NotFoundError(error)) {
            return res.status(404).json({ error: 'Production archive was not found in storage' });
        }
        console.error('Download template archive error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/', requireSiteOwner, async (req, res) => {
    try {
        const siteId = parseSiteId(req);
        if (!siteId) {
            return res.status(400).json({ error: 'A valid siteId query parameter is required' });
        }

        const validationResult = createTemplateSchema.safeParse(req.body);
        if (!validationResult.success) {
            return res.status(400).json({
                error: (validationResult.error as any).errors?.[0]?.message || validationResult.error.issues?.[0]?.message,
            });
        }

        const { name } = validationResult.data;
        const createdBy = (req as any).__xpressAccessResult?.tokenPayload?.userId || null;
        const slug = await createUniqueTemplateSlug(name);

        const doc = {
            siteId,
            name,
            slug,
            createdBy,
            createdAt: new Date(),
            updatedAt: new Date(),
        };

        const result = await getDb().collection('user_templates').insertOne(doc);

        return res.status(201).json({
            message: 'Template created',
            template: {
                _id: String(result.insertedId),
                ...doc,
            },
        });
    } catch (error) {
        if ((error as { code?: number }).code === 11000) {
            return res.status(409).json({ error: 'A template with this slug already exists' });
        }
        console.error('Create template error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/deploy', requireSiteOwner, upload.single('archive'), async (req, res) => {
    const archivePath = req.file?.path;

    try {
        const query = deployQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid deploy query parameters',
            });
        }

        if (!archivePath) {
            return res.status(400).json({ error: 'Archive file is required' });
        }

        const { siteId, slug, branch } = query.data;
        if (branch === 'preview') {
            return res.status(400).json({
                error: 'Cannot deploy to the preview branch. Use xpress-cli templates preview instead.',
            });
        }
        if (branch !== 'test') {
            return res.status(400).json({ error: PROMOTE_VIA_APP_MESSAGE });
        }

        const template = await getDb().collection('user_templates').findOne({
            siteId,
            slug,
        });

        if (!template) {
            return res.status(404).json({ error: 'Template not found for this site' });
        }

        const lastDeployJobId = getTestLastDeployJobId({
            test: template.test,
            lastDeployJobId: template.lastDeployJobId,
        });
        if (lastDeployJobId && ObjectId.isValid(lastDeployJobId)) {
            const lastDeployJob = await getDb().collection('jobs').findOne({
                _id: new ObjectId(lastDeployJobId),
            });

            if (lastDeployJob && lastDeployJob.finalStatus !== 'completed' && lastDeployJob.finalStatus !== 'failed') {
                return res.status(409).json({
                    error: `Already the last deployment is being processed with the job id ${lastDeployJobId}`,
                    jobId: lastDeployJobId,
                });
            }
        }

        const { uploaded, profile } = await publishArchiveToBranch(
            template._id,
            archivePath,
            slug,
            branch,
            true,
        );

        const job = await xpressQueue.createJob(siteId, 'run-test', JSON.stringify({
            siteId,
            templateId: String(template._id),
            templateSlug: slug,
        }), 1);
        await xpressQueue.pushToQueue('run-test', job);

        const jobId = String(job._id);
        await getDb().collection('user_templates').updateOne(
            { _id: template._id },
            {
                $set: { 'test.lastDeployJobId': jobId, updatedAt: new Date() },
                $unset: { lastDeployJobId: 1 },
            },
        );

        return res.json({
            message: 'Template deployed',
            slug,
            branch,
            files: uploaded,
            [branch]: {
                ...profile,
                lastDeployJobId: jobId,
            },
            jobId,
            job,
        });
    } catch (error) {
        if (error instanceof TemplateManifestError) {
            return res.status(400).json({ error: error.message });
        }
        console.error('Deploy template error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    } finally {
        if (archivePath) {
            await rm(archivePath, { force: true });
        }
    }
});

const previewDeployQuerySchema = z.object({
    siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
    slug: z.string().regex(templateSlugPattern, 'A valid slug query parameter is required'),
});

router.post('/preview', requireSiteOwner, upload.single('archive'), async (req, res) => {
    const archivePath = req.file?.path;

    try {
        const query = previewDeployQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid preview query parameters',
            });
        }

        if (!archivePath) {
            return res.status(400).json({ error: 'Archive file is required' });
        }

        const previewBaseDomain = (process.env.PREVIEW_BASE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, '').replace(/^\.+/, '');
        if (!previewBaseDomain) {
            return res.status(500).json({ error: 'PREVIEW_BASE_DOMAIN is not configured' });
        }

        const { siteId, slug } = query.data;
        const template = await getDb().collection('user_templates').findOne({
            siteId,
            slug,
        });

        if (!template) {
            return res.status(404).json({ error: 'Template not found for this site' });
        }

        const { uploaded, profile } = await publishArchiveToBranch(
            template._id,
            archivePath,
            slug,
            'preview',
            false,
        );

        const endpointDoc = {
            siteId,
            templateSlug: slug,
            templateBranch: 'preview',
            type: 'cli-preview',
            createdAt: new Date(),
        };
        const inserted = await getDb().collection('preview_endpoints').insertOne(endpointDoc);
        const endpointId = String(inserted.insertedId);
        const url = previewEndpointOrigin(endpointId);

        await emitPreviewUpdate(siteId);

        return res.json({
            message: 'Template preview published',
            slug,
            branch: 'preview',
            files: uploaded,
            preview: profile,
            endpointId,
            url,
        });
    } catch (error) {
        if (error instanceof TemplateManifestError) {
            return res.status(400).json({ error: error.message });
        }
        console.error('Preview template error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    } finally {
        if (archivePath) {
            await rm(archivePath, { force: true });
        }
    }
});

router.post('/preview-file', requireSiteOwner, acceptPreviewFile, async (req, res) => {
    const filePath = req.file?.path;

    try {
        const query = previewFileQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid preview file query parameters',
            });
        }

        if (!filePath) {
            return res.status(400).json({ error: 'File is required' });
        }

        const relativePath = safeTemplateRelativePath(query.data.path);
        if (!relativePath || relativePath.endsWith('.tgz')) {
            return res.status(400).json({ error: 'A valid relative file path is required' });
        }

        const size = req.file?.size || 0;
        if (size > MAX_FILE_BYTES) {
            return res.status(400).json({ error: `File exceeds the ${MAX_FILE_BYTES} byte limit` });
        }

        const { siteId, slug } = query.data;
        const template = await getDb().collection('user_templates').findOne({
            siteId,
            slug,
        });

        if (!template) {
            return res.status(404).json({ error: 'Template not found for this site' });
        }

        let body = await readFile(filePath);
        if (relativePath === 'template.json') {
            const prepared = prepareUploadedManifest(body.toString('utf8'));
            if (prepared.error) {
                return res.status(400).json({ error: prepared.error });
            }
            if (prepared.changed) {
                body = Buffer.from(prepared.body);
            }
        }
        await uploadTemplateBranchFile(slug, 'preview', relativePath, body);
        await setTemplateFileCache(slug, 'preview', relativePath, body.toString('utf8'));

        await getDb().collection('user_templates').updateOne(
            { _id: template._id },
            { $set: { updatedAt: new Date() } },
        );

        await emitPreviewUpdate(siteId);

        return res.json({
            message: 'Preview file uploaded',
            slug,
            path: relativePath,
        });
    } catch (error) {
        if ((error as { code?: string }).code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: `File exceeds the ${MAX_FILE_BYTES} byte limit` });
        }
        console.error('Preview file upload error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    } finally {
        if (filePath) {
            await rm(filePath, { force: true });
        }
    }
});

router.delete('/preview-file', requireSiteOwner, async (req, res) => {
    try {
        const query = previewFileQuerySchema.safeParse(req.query);
        if (!query.success) {
            return res.status(400).json({
                error: query.error.issues[0]?.message || 'Invalid preview file query parameters',
            });
        }

        const relativePath = safeTemplateRelativePath(query.data.path);
        if (!relativePath || relativePath.endsWith('.tgz')) {
            return res.status(400).json({ error: 'A valid relative file path is required' });
        }

        const { siteId, slug } = query.data;
        const template = await getDb().collection('user_templates').findOne({
            siteId,
            slug,
        });

        if (!template) {
            return res.status(404).json({ error: 'Template not found for this site' });
        }

        await deleteTemplateBranchFile(slug, 'preview', relativePath);
        await deleteTemplateFileCache(slug, 'preview', relativePath);

        await getDb().collection('user_templates').updateOne(
            { _id: template._id },
            { $set: { updatedAt: new Date() } },
        );

        await emitPreviewUpdate(siteId);

        return res.json({
            message: 'Preview file deleted',
            slug,
            path: relativePath,
        });
    } catch (error) {
        console.error('Preview file delete error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;

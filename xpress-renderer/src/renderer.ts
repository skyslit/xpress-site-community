import ejs from 'ejs';
import path from 'path';
import fs from 'fs';
import { getDb } from './db';
import { ObjectId } from 'mongodb';
import * as storeSettingsRepository from './repositories/store-settings-repository';
import * as siteRepository from './repositories/site-repository';
import { getCustomIntegrations } from './custom-integrations';
import { getColors } from './renderer-utils/color-calculator';
import { escapeHtmlAttr } from './renderer-utils/render-markdown';
import { attachOrganizationSchema } from './renderer-utils/seo/schema-utils';
import { getController, initializeControllers, getPredefinedPageSlugs } from './template-controllers';
import { initializeBlockControllers } from './block-controllers';
import { getAssetUrl, getRendererAssetBaseUrl } from './renderer-utils/get-asset-url';
import { renderResponsiveImage } from './renderer-utils/responsive-image';
import { renderMutedSiteVideo } from './renderer-utils/site-video';
import { attachDeliverySettings } from './renderer-utils/attach-delivery-settings';
import { isPrebuiltPageId, resolvePrebuiltPageSlug } from './prebuilt-pages';
import { getBrandBadge } from './brand-badge';
import { getPreviewBadge } from './preview-badge';
import { getStoreClosedPrivateMode } from './request-context';
import { getCachedTemplateFile } from './template-storage';
import { logCaught } from './lib/story-log';
import { getStoreCountry } from './lib/store-currency';
import { enrichButtonActionsInItems } from './block-controllers/button-action-enricher';
import { bindCustomBlocks } from './block-controllers/custom-data';

type SubscriptionPlan = 'free' | 'lite' | 'litePlus' | 'pro' | 'commercial';

initializeControllers();
initializeBlockControllers();

const TEMPLATE_PATH = path.join(process.cwd(), 'templates');
const PAGES_COLLECTION = 'pages';
const PAGES_STAGING_COLLECTION = 'pages_staging';
const NAVBAR_STAGING_COLLECTION = 'navbar_staging';

async function findPageDoc(siteId: string, filter: Record<string, any>, useStagingPages?: boolean) {
    const query = { ...filter, siteId: ObjectId.createFromHexString(siteId) };
    if (useStagingPages) {
        const staging = await getDb().collection(PAGES_STAGING_COLLECTION).findOne(query);
        if (staging) {
            return staging;
        }
    }
    return getDb().collection(PAGES_COLLECTION).findOne(query);
}

async function findPagesByIds(siteId: string, ids: ObjectId[], useStagingPages?: boolean) {
    if (!ids.length) {
        return [];
    }

    const siteObjectId = ObjectId.createFromHexString(siteId);
    if (!useStagingPages) {
        return getDb().collection(PAGES_COLLECTION).find({
            siteId: siteObjectId,
            _id: { $in: ids },
        }).toArray();
    }

    const staging = await getDb().collection(PAGES_STAGING_COLLECTION).find({
        siteId: siteObjectId,
        _id: { $in: ids },
    }).toArray();
    const foundIds = new Set(staging.map((page) => page._id.toString()));
    const missingIds = ids.filter((id) => !foundIds.has(id.toString()));
    const live = missingIds.length
        ? await getDb().collection(PAGES_COLLECTION).find({
            siteId: siteObjectId,
            _id: { $in: missingIds },
        }).toArray()
        : [];

    return [...staging, ...live];
}
const FOOTER_POLICY_TYPES = [
    { type: 'privacy', label: 'Privacy Policy', url: '/privacy-policy' },
    { type: 'terms', label: 'Terms & Conditions', url: '/terms-and-conditions' },
    { type: 'refund', label: 'Refund Policy', url: '/refund-policy' },
    { type: 'shipping', label: 'Shipping Policy', url: '/shipping-policy' }
] as const;

/** Cache-bust client bundle (gitignored); updates when `public/js/bundle.js` is rebuilt. */
function getClientBundleCacheQuery(): string {
    try {
        const bundlePath = path.join(process.cwd(), 'public', 'js', 'bundle.js');
        return String(fs.statSync(bundlePath).mtimeMs);
    } catch {
        return '0';
    }
}

function wrapRenderedBlock(block: { id?: unknown } | null | undefined, html: string): string {
    const blockId = block?.id != null ? String(block.id).trim() : '';
    if (!blockId) return html;
    return `<div data-xpress-block-id="${escapeHtmlAttr(blockId)}" style="scroll-margin-top: var(--site-header-offset, 0px);">${html}</div>`;
}

/**
 * Extract base domain from hostname
 * Examples:
 * - subdomain.example.com -> example.com
 * - localhost -> xpress-test.in (for development)
 * - example.com -> example.com
 */
function extractBaseDomain(hostname: string | undefined): string {
    if (!hostname) {
        return '';
    }

    // Handle localhost for development
    if (hostname === 'localhost' || hostname.startsWith('localhost:')) {
        return 'xpress-test.in';
    }

    // Remove port if present
    const hostWithoutPort = hostname.split(':')[0];

    // Split by dots
    const parts = hostWithoutPort.split('.');

    // If we have at least 2 parts, take the last 2
    // For example: subdomain.example.com -> example.com
    if (parts.length >= 2) {
        return parts.slice(-2).join('.');
    }

    // Fallback: return the hostname as-is
    return hostWithoutPort;
}

export type ContextData = {
    getAssetUrl: (siteId: string, assetId: string) => string;
    baseDomain: string;
    hostname: string;
    templateId?: string;
    header: any;
    page: any;
    seo: { title: string; description: string; faviconHref: string | null; imageUrl?: string | null };
    footer: {
        categories: any[];
        collections: any[];
        policies: any[];
        sections: any[];
    };
    __content?: any;
    site: any;
    siteId: string;
    headersAppend?: Array<{ type: string, content: string }>;
    bodyAppend?: Array<{ type: string, content: string }>;
    primaryColor: string;
    primaryForeground: string;
    primaryRgb: string | null;
    primaryRgbObj: any;
    blocks: any[];
    storeSettings: any;
    hideHeader: boolean;
    hideFooter: boolean;
    hideWhatsApp: boolean;
    disableCustomIntegrations: boolean;
    hasTawkTo: boolean;
    getTemplatedValue: (dataObj: any) => any | undefined;
    resolveButtonHref: (buttonAction: any) => string;
    renderResponsiveImage: typeof renderResponsiveImage;
    renderMutedSiteVideo: typeof renderMutedSiteVideo;
    subscriptionPlan: SubscriptionPlan | null;
    shouldHideBadge: boolean;
    whatsappNumber: string | null;
    currencySymbol: string;
    taxIdLabel: string;
}

let __testPatternPrefix: string | null = null;
function getTestPatternPrefix(): string {
    if (__testPatternPrefix) {
        return __testPatternPrefix;
    }

    __testPatternPrefix = `tm-${btoa(process.env.INTERNAL_SECRET_KEY)}-`;
    return __testPatternPrefix;
}

async function getTemplate(siteId: string, fileName: string, templateName: string = 'default', templateBranch: string = 'production') {
    if (templateName === 'default' || templateName === 'dark') {
        try {
            const filePath = path.join(TEMPLATE_PATH, templateName, fileName);
            if (!fs.existsSync(filePath)) {
                console.warn(`Template file not found: ${filePath}`);
                return '';
            }
    
            return fs.readFileSync(filePath, 'utf8');
        } catch (e) {
            logCaught('Template file failed', e, { fileName, templateName }, { siteId });
            return '';
        }
    }

    const TEST_PAT_PREFIX = getTestPatternPrefix();
    const templateTestMode = String(templateName).startsWith(TEST_PAT_PREFIX);
    const query = {};

    if (templateTestMode === true) {
        templateName = templateName.replace(TEST_PAT_PREFIX, '');
        templateBranch = 'test';

        query['slug'] = templateName;
    } else {
        query['$or'] = [
            {
                slug: templateName,
                access: 'public'
            },
            {
                slug: templateName,
                siteId
            }
        ]
    }

    const template = await getDb().collection('user_templates').findOne(query);

    if (template) {
        try {
            const content = await getCachedTemplateFile(template.slug, templateBranch, fileName);
            if (content == null) {
                console.warn(`Template file not found in Spaces: ${template.slug}/${templateBranch}/${fileName}`);
                return '';
            }
            return content;
        } catch (e) {
            logCaught('Template file failed', e, { fileName, templateName }, { siteId });
            return '';
        }
    }

    return 'Template not found by name: ' + templateName;
}

function renderError(title: string, message: string) {
    return `
    <div style="font-family: monospace; color: red; padding: 10px; border: 1px solid red; background-color: #f8d7da; border-color: #f5c6cb; border-radius: 4px;">${title}, <pre style="white-space: pre-wrap; font-family: monospace;">${String(message).replace(/</g, '&lt;').replace(/>/g, '&gt;') || 'Unknown error'}</pre></div>`;
}

async function loadTemplateStyle(siteId: string, templateId: string, templateBranch: string = 'production') {
    if (templateId === 'default' || templateId === 'dark') {
        const globalsPath = path.join(TEMPLATE_PATH, templateId, 'globals.css');
        const stylePath = path.join(TEMPLATE_PATH, templateId, 'style.css');

        const globalsStr = fs.existsSync(globalsPath) ? fs.readFileSync(globalsPath, 'utf8') : '';
        const styleStr = fs.existsSync(stylePath) ? fs.readFileSync(stylePath, 'utf8') : '';
        
        return {
            globalsStr,
            styleStr
        }
    } else {
        const template = await getDb().collection('user_templates').findOne({
            $or: [
                {
                    slug: templateId,
                    access: 'public'
                },
                {
                    slug: templateId,
                    siteId
                }
            ]
        });

        if (template) {
            let globalsStr = '';
            let styleStr = '';
            try {
                globalsStr = await getCachedTemplateFile(template.slug, templateBranch, 'globals.css') || '';
                if (!globalsStr) {
                    console.warn(`Template file not found in Spaces: ${template.slug}/${templateBranch}/globals.css`);
                }
            } catch (e) {
                logCaught('Template style failed', e, { fileName: 'globals.css', templateId }, { siteId });
            }
            
            try {
                styleStr = await getCachedTemplateFile(template.slug, templateBranch, 'style.css') || '';
                if (!styleStr) {
                    console.warn(`Template file not found in Spaces: ${template.slug}/${templateBranch}/style.css`);
                }
            } catch (e) {
                logCaught('Template style failed', e, { fileName: 'style.css', templateId }, { siteId });
            }

            return {
                globalsStr,
                styleStr
            }
        }
    }

    return {
        globalsStr: '',
        styleStr: ''
    }
}

export async function getStyle(siteId: string, templateId: string, templateBranch: string = 'production') {
    const { globalsStr, styleStr } = await loadTemplateStyle(siteId, templateId, templateBranch);

    // Load globals first so template-level styles can override.
    const primaryUtilitiesCss = `
/* ------------------------------------------------------------
   Primary utility classes (Tailwind-like)
   This is appended globally so any template gets bg-primary support.
   Reads from:
   - --primary (hex)
   - --primary-rgb (space-separated "r g b") injected on <html>
------------------------------------------------------------ */

.bg-primary { background-color: var(--primary) !important; }
.text-primary { color: var(--primary) !important; }
.border-primary { border-color: var(--primary) !important; }

.ring-primary { --tw-ring-color: rgb(var(--primary-rgb, 43 162 111) / 0.5) !important; }
.focus\\:ring-primary:focus { --tw-ring-color: rgb(var(--primary-rgb, 43 162 111) / 0.5) !important; }
.focus\\:border-primary:focus { border-color: var(--primary) !important; }

.bg-primary\\/10 { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.1) !important; }
.bg-primary\\/20 { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.2) !important; }
.bg-primary\\/50 { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.5) !important; }
.bg-primary\\/80 { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.8) !important; }
.bg-primary\\/90 { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.9) !important; }

.hover\\:bg-primary\\/20:hover { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.2) !important; }
.hover\\:bg-primary\\/80:hover { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.8) !important; }
.hover\\:bg-primary\\/90:hover { background-color: rgb(var(--primary-rgb, 43 162 111) / 0.9) !important; }

.border-primary\\/20 { border-color: rgb(var(--primary-rgb, 43 162 111) / 0.2) !important; }
.border-primary\\/50 { border-color: rgb(var(--primary-rgb, 43 162 111) / 0.5) !important; }
.group:hover .group-hover\\:border-primary\\/50 { border-color: rgb(var(--primary-rgb, 43 162 111) / 0.5) !important; }

.text-primary\\/80 { color: rgb(var(--primary-rgb, 43 162 111) / 0.8) !important; }
.hover\\:text-primary\\/80:hover { color: rgb(var(--primary-rgb, 43 162 111) / 0.8) !important; }
`.trim();

    return `${globalsStr}\n\n${primaryUtilitiesCss}\n\n${styleStr}`.trim();
}

export class Renderer {
    /** Data that gets injected into the templates. */
    async getContext(siteId: string, options?: { useStagingPages?: boolean }): Promise<ContextData> {
        // Fetch site data (enriched with formatted social media URLs and logoUrl)
        const site = await siteRepository.findById(siteId);

        if (!site) {
            throw new Error(`Site not found for siteId: ${siteId}`);
        }

        const { headerLinks, footerLinks } = await this.getNavigationLinksV2(site, options?.useStagingPages);

        // SEO
        const rawLogo = (site as any)?.site?.headers?.contents?.logo;
        const logo = (rawLogo &&
            typeof rawLogo === 'object' &&
            rawLogo.imageId &&
            typeof rawLogo.imageId === 'string' &&
            rawLogo.imageId.trim() !== '') ? rawLogo : null;

        const siteMeta = site?.site?.meta?.siteMeta;
        const faviconImageId = (siteMeta?.favicon?.imageId || '').trim() || null;

        const faviconHref = faviconImageId
            ? getAssetUrl(siteId, faviconImageId)
            : (site?.logoUrl || null);

        // Default meta image: home page hero block cover image (used when no page-specific image)
        const homePageData = await findPageDoc(siteId, { pageType: 'home' }, options?.useStagingPages);
        let heroImageId = null;
        if (homePageData) {
            const heroBlock = homePageData?.blocks?.find((b: any) => b.type === 'hero');
            heroImageId = heroBlock?.data?.imageId;
        }

        const logoUrl = (site as any)?.logoUrl || null;
        const storeSettings = await storeSettingsRepository.findOne(String(siteId))
        const { primaryColor, primaryForeground, primaryRgb, primaryRgbObj } = getColors((site as any)?.site?.meta?.primaryColor);
        
        let subscriptionPlan: SubscriptionPlan | null = null;

        const customerInfo = await getDb().collection('customers').findOne({ siteId });
        if (customerInfo) {
            subscriptionPlan = (customerInfo?.subscription?.notes?.plan as SubscriptionPlan | null) || 'free';
        }

        const whatsappNumber = site?.site?.meta?.socialMediaUrls?.whatsapp || null;
        const storeCountry = getStoreCountry(site);

        const c: ContextData = {
            getAssetUrl,
            baseDomain: process.env.BASE_DOMAIN,
            hostname: '',
            header: {
                links: headerLinks,
                siteId: siteId,
                logo: logo,
                logoUrl: logoUrl,
            },
            site,
            siteId,
            templateId: (site as any)?.site?.meta?.templateId,
            page: {
                storeSettings: storeSettings || {
                    paymentMethods: [],
                    taxSettings: {},
                    deliverySettings: {},
                    tradePolicies: {},
                    isIndia: storeCountry.isIndia,
                }
            },
            seo: {
                title: siteMeta?.metaTitle || '',
                description: siteMeta?.metaDescription || '',
                faviconHref,
                imageUrl: getAssetUrl(siteId, heroImageId)
            },
            footer: {
                categories: [],
                collections: [],
                policies: [],
                sections: footerLinks
            },
            __content: {
                header: '',
                footer: '',
                layout: '',
                content: '',
                blocks: ''
            },
            headersAppend: [],
            bodyAppend: [],
            primaryColor,
            primaryForeground,
            primaryRgb,
            primaryRgbObj,
            blocks: [],
            storeSettings,
            hideHeader: false,
            hideFooter: false,
            hideWhatsApp: false,
            disableCustomIntegrations: false,
            hasTawkTo: false,
            getTemplatedValue: (dataObj: any) => {
                return dataObj?.[c.templateId] || undefined;
            },
            resolveButtonHref: (buttonAction: any) => {
                if (!buttonAction || buttonAction.type === 'no-link') return '#';

                if (buttonAction.type === 'product') {
                    if (buttonAction.productSlug) {
                        return `/products/${encodeURIComponent(buttonAction.productSlug)}`;
                    }
                    return '#';
                }

                if (buttonAction.type === 'category') {
                    if (buttonAction.categorySlug) {
                        return `/products?category=${encodeURIComponent(buttonAction.categorySlug)}`;
                    }
                    return '#';
                }

                if (buttonAction.type === 'page') {
                    if (buttonAction.pageType === 'home' || buttonAction.pageSlug === 'home') {
                        return '/';
                    }
                    if (buttonAction.pageSlug) {
                        return `/${encodeURIComponent(buttonAction.pageSlug)}`;
                    }
                    return '#';
                }

                if (buttonAction.type === 'external' || buttonAction.type === 'link') {
                    let linkUrl = buttonAction.linkUrl || buttonAction.url || '#';
                    if (
                        linkUrl &&
                        linkUrl !== '#' &&
                        !linkUrl.startsWith('http://') &&
                        !linkUrl.startsWith('https://') &&
                        !linkUrl.startsWith('/')
                    ) {
                        linkUrl = `https://${linkUrl}`;
                    }
                    return linkUrl;
                }

                if (buttonAction.type === 'url' && buttonAction.url) {
                    return buttonAction.url;
                }

                return '#';
            },
            renderResponsiveImage,
            renderMutedSiteVideo,
            subscriptionPlan,
            shouldHideBadge: subscriptionPlan === 'lite' || subscriptionPlan === 'free' ? false : true,
            whatsappNumber,
            currencySymbol: storeCountry.currencySymbol,
            taxIdLabel: storeCountry.taxIdLabel,
        }

        return c;
    }

    private async getNavigationLinksV2(siteDoc: any, useStagingPages?: boolean): Promise<{ headerLinks: any[], footerLinks: any[] }> {
        let result: { headerLinks: any[], footerLinks: any[] } = { headerLinks: [], footerLinks: [] } = {
            headerLinks: [],
            footerLinks: []
        };

        let navLinks = siteDoc?.site?.navBarLinks || [];
        let footerLinks = siteDoc?.site?.footerLinks || [];

        if (useStagingPages && siteDoc._id) {
            const staging = await getDb().collection(NAVBAR_STAGING_COLLECTION).findOne({ _id: siteDoc._id });
            if (staging) {
                navLinks = staging.navBarLinks || [];
                footerLinks = staging.footerLinks || [];
            }
        }

        const productIdSlugMap: any = {};
        const categoryIdSlugMap: any = {};
        const collectionIdSlugMap: any = {};
        const pageIdSlugMap: any = {};

        for (const link of navLinks) {
            if (link.type === 'product') {
                productIdSlugMap[link.productId] = false;
            } else if (link.type === 'category') {
                categoryIdSlugMap[link.categoryId] = false;
            } else if (link.type === 'collection') {
                collectionIdSlugMap[link.collectionId] = false;
            } else if (link.type === 'page') {
                pageIdSlugMap[link.pageId] = false;
            }
        }

        for (const section of footerLinks) {
            for (const link of section.links) {
                if (link.type === 'product') {
                    productIdSlugMap[link.productId] = false;
                } else if (link.type === 'category') {
                    categoryIdSlugMap[link.categoryId] = false;
                } else if (link.type === 'collection') {
                    collectionIdSlugMap[link.collectionId] = false;
                } else if (link.type === 'page') {
                    pageIdSlugMap[link.pageId] = false;
                }
            }
        }

        const products = await getDb().collection('products').find({ _id: { $in: Object.keys(productIdSlugMap).map(id => ObjectId.createFromHexString(id)) } }).toArray();
        for (const product of products) {
            productIdSlugMap[product._id.toString()] = product.slug;
        }

        const categories = await getDb().collection('categories').find({ _id: { $in: Object.keys(categoryIdSlugMap).map(id => ObjectId.createFromHexString(id)) } }).toArray();
        for (const category of categories) {
            categoryIdSlugMap[category._id.toString()] = category.slug;
        }

        const collections = await getDb().collection('collections').find({ _id: { $in: Object.keys(collectionIdSlugMap).map(id => ObjectId.createFromHexString(id)) } }).toArray();
        for (const collection of collections) {
            collectionIdSlugMap[collection._id.toString()] = collection.slug;
        }

        const pages = await findPagesByIds(
            String(siteDoc._id),
            Object.keys(pageIdSlugMap)
                .filter((id) => ObjectId.isValid(id))
                .map((id) => ObjectId.createFromHexString(id)),
            useStagingPages,
        );
        for (const page of pages) {
            pageIdSlugMap[page._id.toString()] = page.slug;
        }

        for (const pageId of Object.keys(pageIdSlugMap)) {
            if (isPrebuiltPageId(pageId)) {
                const slug = resolvePrebuiltPageSlug(pageId);
                if (slug) {
                    pageIdSlugMap[pageId] = slug;
                }
            }
        }

        const processLink = (link: any) => {
            if (link.type === 'product') {
                link.slug = productIdSlugMap[link.productId] || link.productId;
                link.href = `/products/${encodeURIComponent(link.slug)}`;
            } else if (link.type === 'category') {
                link.slug = categoryIdSlugMap[link.categoryId] || link.categoryId;
                link.href = `/products?category=${encodeURIComponent(link.slug)}`;
            } else if (link.type === 'collection') {
                link.slug = collectionIdSlugMap[link.collectionId] || link.collectionId;
                link.href = `/products?collection=${encodeURIComponent(link.slug)}`;
            } else if (link.type === 'page') {
                link.slug = pageIdSlugMap[link.pageId] || link.pageId;
                if (link.slug === 'home') {
                    link.href = '/';
                } else {
                    link.href = `/${encodeURIComponent(link.slug)}`;
                }
            }

            if (link.openInNewTab) {
                link.target = '_blank';
            } else {
                link.target = '_self';
            }

            delete link.targetName;
            delete link.slug;
            delete link.type;
        }

        for (const link of navLinks) {
            processLink(link);
        }

        for (const section of footerLinks) {
            for (const link of section.links) {
                processLink(link);
            }
        }

        result.headerLinks = navLinks;
        result.footerLinks = footerLinks;

        return result;
    }

    async render(pageSlug: string, siteId: string, args?: any) {
        const useStagingPages = !!(args as any)?.useStagingPages;
        const page: any = await findPageDoc(siteId, { slug: pageSlug }, useStagingPages);
        
        if (!page && !getPredefinedPageSlugs().includes(pageSlug)) {
            return null;
        }

        // Link pages should not be rendered - they redirect to external URLs
        if (page && (page.pageType === 'link' || page.pageType === 'Link')) {
            return null;
        }

        const pageController = getController(pageSlug, page);
        const context = await this.getContext(siteId, { useStagingPages });

        // Extract base domain from hostname (passed via args or use default)
        if (!args?.hostname) {
            throw new Error('Hostname is required');
        }

        context.hostname = args?.hostname;
        context.baseDomain =  extractBaseDomain(context.hostname);

        // Resolve selected template (defaults to "default")
        // Check for themePreview query parameter first (for app preview)
        const templateId =
            (args as any)?.themePreview ??
            (context.site as any)?.site?.meta?.templateId ??
            'default';
        context.templateId = templateId;
        const templateBranch = (args as any)?.themeBranch || 'production';

        await attachDeliverySettings(context);
        attachOrganizationSchema(context);
        const previewBase = (process.env.PREVIEW_BASE_DOMAIN || '').trim();
        const isPreview = !!previewBase && args.hostname.endsWith(`.${previewBase}`);
        const customIntegrations = await getCustomIntegrations(siteId, isPreview);

        const headTemplate = ejs.compile(await getTemplate(siteId, 'head.html', templateId, templateBranch));
        const fileTemplate = ejs.compile(await getTemplate(siteId, pageController.getTemplateFilename(), templateId, templateBranch));

        const layoutTemplate = ejs.compile(await getTemplate(siteId, 'layout.html', templateId, templateBranch));
        const headerTemplate = ejs.compile(await getTemplate(siteId, 'header.html', templateId, templateBranch));
        const footerTemplate = ejs.compile(await getTemplate(siteId, 'footer.html', templateId, templateBranch));

        await pageController.processContext(context, args);

        context.hasTawkTo =
            !context.disableCustomIntegrations && customIntegrations.hasTawkTo;

        context.blocks = await pageController.getProcessedBlocks(context);
        try {
            const manifestRaw = await getTemplate(siteId, 'template.json', templateId, templateBranch);
            await bindCustomBlocks(context.blocks, siteId, manifestRaw);
        } catch (error) {
            logCaught('Custom block data failed', error, { templateId, templateBranch }, { siteId });
        }

        const activeTemplateSlug = templateId.startsWith(getTestPatternPrefix())
            ? templateId.slice(getTestPatternPrefix().length)
            : templateId;

        if (context.blocks?.length > 0) {
            for (const block of context.blocks) {
                try {
                    if (block?.data?.dontRender === true) {
                        continue;
                    }
                    if (block?.type === 'template-block' && block?.data?.templateSlug !== activeTemplateSlug) {
                        continue;
                    }
                    if (!block?.templateFilename) {
                        continue;
                    }

                    const templateSource = await getTemplate(siteId, block.templateFilename, templateId, templateBranch);
                    if (!templateSource || templateSource.startsWith('Template not found')) {
                        continue;
                    }

                    let blockHtml = '';
                    if (block?.data?.marginTop) {
                        const marginTop = context.getTemplatedValue(block?.data?.marginTop);
                        if (!isNaN(marginTop)) {
                            blockHtml += `<div style="margin-top: ${marginTop}px;"></div>`;
                        }
                    }
                    const blockTemplate = ejs.compile(templateSource);
                    blockHtml += blockTemplate({
                        ...context,
                        block
                    });
                    if (block?.data?.marginBottom) {
                        const marginBottom = context.getTemplatedValue(block?.data?.marginBottom);
                        if (!isNaN(marginBottom)) {
                            blockHtml += `<div style="margin-bottom: ${marginBottom}px;"></div>`;
                        }
                    }
                    context.__content.blocks += wrapRenderedBlock(block, blockHtml);
                } catch (e) {
                    logCaught('Block render failed', e, { blockType: block?.type }, { siteId });
                    context.__content.blocks += wrapRenderedBlock(
                        block,
                        renderError('Error rendering block', `${block.type}: ${e?.message || 'Unknown error'}`),
                    );
                }
            }
        }

        if (context.hideHeader === true) {
            context.__content.header = '';
        } else {
            try {
                const annTexts = context.site?.site?.meta?.announcements?.texts;
                if (annTexts?.length) {
                    await enrichButtonActionsInItems(annTexts, siteId, (item) => item?.link);
                }
                context.__content.header = headerTemplate(context);
            } catch (e) {
                logCaught('Header render failed', e, undefined, { siteId });
                context.__content.header = renderError('Error rendering header', `${e?.message || 'Unknown error'}`);
            }
        }

        if (context.hideFooter === true) {
            context.__content.footer = '';
        } else {
            try {
                context.__content.footer = footerTemplate(context);
            } catch (e) {
                logCaught('Footer render failed', e, undefined, { siteId });
                context.__content.footer = renderError('Error rendering footer', `${e?.message || 'Unknown error'}`);
            }
        }

        try {
            context.__content.content = fileTemplate(context);
        } catch (e) {
            logCaught('Content render failed', e, undefined, { siteId });
            context.__content.content = renderError('Error rendering content', `${e?.message || 'Unknown error'}`);
        }

        try {
            context.__content.layout = layoutTemplate(context);
        } catch (e) {
            logCaught('Layout render failed', e, undefined, { siteId });
            context.__content.layout = renderError('Error rendering layout', `${e?.message || 'Unknown error'}`);
        }

        const htmlThemeStyleParts = [
            `--primary:${context.primaryColor}`,
            `--primary-foreground:${context.primaryForeground}`,
            context?.primaryRgbObj ? `--primary-rgb:${context.primaryRgbObj.r} ${context.primaryRgbObj.g} ${context.primaryRgbObj.b}` : ''
        ].filter(Boolean);

        // Prepare site data for client-side analytics
        const siteDataScript = `
            <script>
                window.__XPRESS_SITE_DATA = {
                    siteId: ${JSON.stringify(siteId)},
                    site: ${JSON.stringify(context.site)},
                    baseDomain: ${JSON.stringify(context.baseDomain)},
                    envBaseDomain: ${JSON.stringify(process.env.BASE_DOMAIN)},
                    envSocketUrl: ${JSON.stringify((process.env.SOCKET_PUBLIC_URL || '').trim().replace(/\/+$/, '')).replace(/</g, '\\u003c')},
                    envAnalyticsUrl: ${JSON.stringify((process.env.ANALYTICS_PUBLIC_URL || '').trim().replace(/\/+$/, '')).replace(/</g, '\\u003c')},
                    envIpAddressUrl: ${JSON.stringify((process.env.IP_ADDRESS_PUBLIC_URL || '').trim()).replace(/</g, '\\u003c')},
                    currencySymbol: ${JSON.stringify(context.currencySymbol)}
                };
                ${useStagingPages ? 'window.enableLivePreview = true;' : ''}
                
                // Track page view immediately on load (before bundle.js)
                (function() {
                
                    if (!window.__XPRESS_SITE_DATA || !window.__XPRESS_SITE_DATA.siteId) return;
                    
                    // Store initial page view data for analytics bundle to pick up
                    window.__XPRESS_INITIAL_PAGE_VIEW = {
                        pathname: window.location.pathname,
                        href: window.location.href,
                        timestamp: Date.now()
                    };
                })();

                function getAssetUrl(siteId, imageId) {
                    const isDefault = String(imageId).startsWith('defl-');
                    if (isDefault === true) {
                        siteId = 'default-images';
                        imageId = imageId.replace('defl-', '');
                    }
                    return \`${getRendererAssetBaseUrl()}/\${siteId}/\${imageId}\`;
                }

                function getReviewImageUrl(path) {
                    return \`${getRendererAssetBaseUrl()}/\${path}\`;
                }

                window.__getAssetUrl = getAssetUrl;
                window.__getReviewImageUrl = getReviewImageUrl;
            </script>
        `;

        let badge = '';
        if (useStagingPages) {
            badge = getPreviewBadge();
        } else if (context.shouldHideBadge === true) {
            // Do nothing
        } else {
            badge = getBrandBadge();
        }

        const storeClosedPrivateBar = getStoreClosedPrivateMode()
            ? `<div id="xpress-store-closed-private-bar" role="status" style="position:sticky;top:0;z-index:2147483646;width:100%;background:#111827;color:#fff;text-align:center;padding:8px 12px;font:500 13px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">Private mode — this store is closed to customers.</div>`
            : '';

        return `
            <!DOCTYPE html>
            <html lang="en" style="${htmlThemeStyleParts.join(';')}">
            <head>
                ${context.disableCustomIntegrations ? '' : customIntegrations.headPrepend}
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
                <title>${context.seo.title}</title>
                <meta name="description" content="${context.seo.description}">
                <meta property="og:title" content="${context.seo.title}">
                <meta property="og:description" content="${context.seo.description}">
                ${context.seo.imageUrl ? `<meta property="og:image" content="${context.seo.imageUrl}">
                <meta name="twitter:image" content="${context.seo.imageUrl}">` : ''}
                <meta name="twitter:title" content="${context.seo.title}">
                <meta name="twitter:description" content="${context.seo.description}">
                ${context.seo.faviconHref ? `<link rel="icon" href="${context.seo.faviconHref}">
                <link rel="shortcut icon" href="${context.seo.faviconHref}">
                <link rel="apple-touch-icon" href="${context.seo.faviconHref}">` : ''}
                ${headTemplate(context)}
                <link rel="stylesheet" href="/assets/sites/${siteId}/styles/${templateId}?br=${templateBranch}">
                ${siteDataScript}
                ${context.disableCustomIntegrations ? '' : customIntegrations.headAppend}
                ${context.disableCustomIntegrations ? '' : context.headersAppend.filter(Boolean).map(item => item.content).join('\n')}
            </head>
            <body>
                ${storeClosedPrivateBar}
                ${context.disableCustomIntegrations ? '' : customIntegrations.bodyPrepend}
                <div id="xpress-page-root">${context.__content.layout}</div>
                <script src="/public/js/bundle.js?v=${escapeHtmlAttr(getClientBundleCacheQuery())}"></script>
                ${context.disableCustomIntegrations ? '' : customIntegrations.bodyAppend}
                ${context.bodyAppend.filter(Boolean).map(item => item.content).join('\n')}
                ${badge}
            </body>
            </html>
        `
    }
}
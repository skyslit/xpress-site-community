import { ContextData } from "../renderer";
import { getAssetUrl } from "../renderer-utils/get-asset-url";
import { videoThumbnailCdnUrl } from "../renderer-utils/site-video";
import { PageController } from "./page";
import * as categoryRepository from '../repositories/category-repository';
import * as productRepository from '../repositories/product-repository';
import * as collectionRepository from '../repositories/collection-repository';

export class HomeController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'home.html'
    }

    async processContext(context: ContextData) {
        const siteMeta = context.site?.site?.meta?.siteMeta ?? null;
        const siteMetaTitle = siteMeta?.metaTitle
        const fromSiteDesc = siteMeta?.metaDescription;
        const heroBlock = context.blocks?.find((b: any) => b.type === 'hero');
        const fromSiteTitle = heroBlock?.data?.headline || '';
        const fromBlockDesc = heroBlock?.data?.subtext || '';
        const homeImageUrl = heroBlock?.data?.videoId
            ? videoThumbnailCdnUrl(String(context.siteId), String(heroBlock.data.videoId))
            : heroBlock?.data?.imageId
              ? getAssetUrl(context.siteId, heroBlock.data.imageId)
              : null;
        const pageMetaTitle = String(this.page?.metaTitle || '').trim();
        const pageMetaDescription = String(this.page?.metaDescription || '').trim();
        const homeTitle = pageMetaTitle || siteMetaTitle || fromSiteTitle || context.site?.title;
        const homeDesc = pageMetaDescription || fromSiteDesc || fromBlockDesc;
        
        if (context.seo) {
            context.seo.title = homeTitle;
            context.seo.description = homeDesc;
            if (homeImageUrl) context.seo.imageUrl = homeImageUrl;
        }

        (context.page as any).metaTitle = homeTitle;

        const categoriesCount = await categoryRepository.countDocuments({ siteId: String(context.siteId) });
        const productsCount = await productRepository.countDocuments({ siteId: String(context.siteId) });
        const collectionsCount = await collectionRepository.countDocuments({ siteId: String(context.siteId) });
        const hasBlocks = context.blocks && Array.isArray(context.blocks) && context.blocks.length > 0;

        const isEmpty = categoriesCount === 0 && productsCount === 0 && collectionsCount === 0 && !hasBlocks;
        (context as any).isEmpty = isEmpty;

        // Also set it on the page object for easier access in templates
        (context.page as any).isEmpty = isEmpty;
        return context;
    }
}
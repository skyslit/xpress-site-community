import { ContextData } from "../renderer";
import { PageController } from "./page";
import * as categoryRepository from '../repositories/category-repository';
import * as collectionRepository from '../repositories/collection-repository';

export class ListController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'list.html'
    }

    async processContext(context: ContextData, args?: any) {
        // Fetch category details if category is provided (includes bannerImageUrl from category.bannerImage)
        if (args?.category) {
            const category = await categoryRepository.findBySlug(args.category, context.siteId);
            if (category) {
                context.page.category = category;
            }
        }

        // Fetch collection details if collection is provided (includes bannerImageUrl from collection.bannerImage)
        if (args?.collection) {
            const collection = await collectionRepository.findBySlug(args.collection, context.siteId);
            if (collection) {
                context.page.collection = collection;
            }
        }

        // Expose banner image URL for list header (category or collection banner)
        const listCategory = context.page.category;
        const listCollection = context.page.collection;
        if (listCollection?.bannerImageUrl || listCategory?.bannerImageUrl) {
            (context.page as any).bannerImageUrl = listCollection?.bannerImageUrl || listCategory?.bannerImageUrl;
        }

        // Pass search keyword if provided
        if (args?.keyword) {
            context.page.keyword = args.keyword;
        }
        const category = context.page.category;
        const collection = context.page.collection;
        const listTitle = (category?.title && String(category?.title ?? category?.name).trim()) || (collection?.title && String(collection?.title ?? collection?.name).trim()) || (args?.keyword && String(args.keyword).trim() ? `Search results for ${String(args.keyword).trim()}` : 'Products');
        const listFullTitle = listTitle ? `${listTitle} | ${context.site?.title}` : context.site?.title;
        const hasKeyword = !!(args?.keyword && String(args.keyword).trim());
        const listDescription =
            String(category?.description ?? collection?.description ?? '').trim() ||
            (hasKeyword
                ? `Browse a wide range of products with the best prices, deals, and offers. Find exactly what you’re looking for with our easy search and filters.`
                : `Explore our complete collection of products with the best prices, latest arrivals, and great deals`);
        if (context.seo) {
            context.seo.title = listFullTitle;
            context.seo.description = listDescription || context.seo.description;
            const listBannerUrl = collection?.bannerImageUrl || category?.bannerImageUrl;
            if (listBannerUrl) context.seo.imageUrl = listBannerUrl;
        }
        (context.page as any).metaTitle = listFullTitle;

        return context;
    }
}
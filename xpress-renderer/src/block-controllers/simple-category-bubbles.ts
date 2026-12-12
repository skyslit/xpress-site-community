import { BaseBlockController } from "./base-block";
import * as categoryRepository from "../repositories/category-repository";
import { resolveResponsiveImage } from "../renderer-utils/responsive-image";

export class SimpleCategoryBubblesBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/simple-category-bubbles.html";
    }

    async processBlock(block: any): Promise<any> {
        const categoryIds: string[] = block?.data?.categoryIds || [];
        const siteId = String(this.page.siteId);
        const overrides: Record<string, string> = block?.data?.categoryImageOverrides || {};
        const overridesTab: Record<string, string> = block?.data?.categoryImageOverrides_tab || {};
        const overridesMobile: Record<string, string> = block?.data?.categoryImageOverrides_mobile || {};

        const orderedCategories = await categoryRepository.findByIds(categoryIds, siteId);

        block.data.categories = orderedCategories.map((category) => {
            const categoryId = category?._id?.toString?.() ?? String(category._id);
            const bubbleImageSrcs = resolveResponsiveImage(siteId, {
                imageId: overrides[categoryId] || category.bannerImage || null,
                imageId_tab: overridesTab[categoryId] || null,
                imageId_mobile: overridesMobile[categoryId] || null,
            });

            return {
                ...category,
                bubbleImageSrcs,
            };
        });

        block.data.siteId = siteId;

        return block;
    }
}

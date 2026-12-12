import { BaseBlockController } from "./base-block";
import * as categoryRepository from '../repositories/category-repository';

export class FeaturedCategoriesBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return 'blocks/featured-categories.html';
    }

    async processBlock(block: any): Promise<any> {
        const categoryIds: string[] = block?.data?.categoryIds || [];
        // Use repository to fetch and enrich categories (preserves order)
        const orderedCategories = await categoryRepository.findByIds(categoryIds, this.page.siteId);

        block.data.categories = orderedCategories;
        
        return block;
    }
}
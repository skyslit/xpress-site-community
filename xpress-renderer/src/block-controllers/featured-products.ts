import { BaseBlockController } from "./base-block";
import * as productRepository from '../repositories/product-repository';

export class FeaturedProductsBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return 'blocks/featured-products.html';
    }

    async processBlock(block: any): Promise<any> {
        const productIds = block?.data?.productIds || [];
        const allProducts = await productRepository.findByIds(productIds, String(this.page.siteId));
        block.data.products = allProducts;

        return block
    }
}
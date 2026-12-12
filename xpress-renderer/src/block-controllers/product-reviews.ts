import { ContextData } from "../renderer";
import { BaseBlockController } from "./base-block";

export class ProductReviewsBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/product-reviews.html";
    }

    async processBlock(block: any, context: ContextData): Promise<any> {
        const rawProductId = (context.page as any)?.product?._id;
        block.data.productId = rawProductId?.$oid || rawProductId?.toString?.() || rawProductId || '';
        block.data.product = context.page.product || null;
        return block;
    }
}

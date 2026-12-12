import { ContextData } from "../renderer";
import { PageController } from "./page";

export class CartController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'cart.html'
    }

    async processContext(context: ContextData) {
        const fullTitle = `Cart | ${context.site?.title}`;
        if (context.seo) {
            context.seo.title = fullTitle;
            context.seo.description = 'Review the items in your cart, update quantities, and proceed to secure checkout when you’re ready.';
        }
        (context.page as any).metaTitle = fullTitle;
        context.hideFooter = true;
        context.shouldHideBadge = true;

        return context;
    }
}
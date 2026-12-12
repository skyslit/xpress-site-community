import { PageController } from "./page";

export class ProductNotFoundController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'product-not-found.html'
    }
}
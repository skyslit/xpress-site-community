import { ContextData } from "../renderer";
import { PageController } from "./page";

export class NotFoundController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return '404.html'
    }

    async processContext(context: ContextData, args: any) {
        context.shouldHideBadge = true;
        context.hideWhatsApp = true;
        context.disableCustomIntegrations = true;
        context.hideHeader = true;
        context.hideFooter = true;

        return context;
    }
}
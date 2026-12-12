import { getBlockController } from "../block-controllers";
import { ContextData } from "../renderer";
import { logCaught } from "../lib/story-log";

export class PageController {
    page: any;

    constructor(page: any) {
        this.page = page;
    }

    getTemplateFilename() {
        return 'home.html'
    }

    getBlocks() {
        return this.page?.blocks || [];
    }

    async getProcessedBlocks(context: ContextData) {
        const resultingBlocks: any[] = [];
        const blocks = this.getBlocks();
        for (const block of blocks) {
            const blockController = getBlockController(block.type, this.page, block);
            block.templateFilename = blockController.getTemplateFilename();
            try {
                resultingBlocks.push(await blockController.processBlock(block, context));
            } catch (e) {
                logCaught('Block data failed', e, { blockType: block?.type }, { siteId: context.siteId ? String(context.siteId) : null });
                throw `Error getting data for block ${block.type}: ${e?.message || 'Unknown error'}`
            }
        }

        return resultingBlocks;
    }

    async processContext(context: ContextData, args?: any) {
        const pagePart = String(this.page?.name).trim() || String(this.page?.slug).trim();
        const defaultFullTitle = pagePart ? `${pagePart} | ${context.site?.title}` : context.site?.title;
        const seoTitle = String(this.page?.metaTitle || '').trim() || defaultFullTitle;
        const seoDescription = String(this.page?.metaDescription || '').trim();

        if (context.seo) {
            context.seo.title = seoTitle;
            if (seoDescription) {
                context.seo.description = seoDescription;
            }
        }
        (context.page as any).metaTitle = seoTitle;

        return context;
    }
}
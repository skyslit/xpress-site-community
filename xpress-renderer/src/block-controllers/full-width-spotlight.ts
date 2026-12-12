import { BaseBlockController } from "./base-block";
import { enrichButtonAction } from "./button-action-enricher";
import { resolveResponsiveImage } from "../renderer-utils/responsive-image";
import { resolveSiteVideoForRender } from "../renderer-utils/site-video";

export class FullWidthSpotlightBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/full-width-spotlight.html";
    }

    async processBlock(block: any): Promise<any> {
        const siteId = String(this.page.siteId);
        block.data.siteId = siteId;
        block.data.videoRender = await resolveSiteVideoForRender(siteId, block.data.videoId);
        block.data.imageSrcs = block.data.videoId
            ? null
            : resolveResponsiveImage(siteId, block.data);

        if (block.data.buttonAction) {
            await enrichButtonAction(block.data.buttonAction, siteId);
        }

        return block;
    }
}

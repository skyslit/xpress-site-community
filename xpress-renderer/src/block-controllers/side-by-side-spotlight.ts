import { BaseBlockController } from "./base-block";
import { enrichButtonActionsInItems } from "./button-action-enricher";
import { resolveResponsiveImage } from "../renderer-utils/responsive-image";
import { resolveSiteVideosForRender } from "../renderer-utils/site-video";

export class SideBySideSpotlightBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/side-by-side-spotlight.html";
    }

    async processBlock(block: any): Promise<any> {
        const siteId = String(this.page.siteId);
        block.data.siteId = siteId;

        if (Array.isArray(block.data.items)) {
            await enrichButtonActionsInItems(block.data.items, siteId);
            const videosById = await resolveSiteVideosForRender(
                siteId,
                block.data.items.map((item: any) => item?.videoId),
            );
            block.data.items = block.data.items.map((item: any) => {
                const videoRender = item?.videoId
                    ? videosById.get(item.videoId) || null
                    : null;
                return {
                    ...item,
                    videoRender,
                    imageSrcs: item?.videoId ? null : resolveResponsiveImage(siteId, item),
                };
            });
        }

        return block;
    }
}

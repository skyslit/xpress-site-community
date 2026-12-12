import { BaseBlockController } from "./base-block";

const BLOCK_KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class TemplateBlockController extends BaseBlockController {
    getTemplateFilename(): string {
        const key = this.block?.data?.blockKey;
        if (typeof key !== "string" || !BLOCK_KEY.test(key)) {
            return "";
        }
        return `blocks/${key}.html`;
    }

    async processBlock(block: any): Promise<any> {
        block.data = block.data || {};
        block.data.siteId = this.page?.siteId;
        return block;
    }
}

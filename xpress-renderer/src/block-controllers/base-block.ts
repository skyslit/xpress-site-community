import { ContextData } from "../renderer";

export class BaseBlockController {
    page: any;
    block: any;

    constructor(page: any, block: any) {
        this.page = page;
        this.block = block;
    }

    getTemplateFilename(): string {
        throw new Error('getTemplateFilename method must be implemented');
    }

    processBlock(block: any, context: ContextData): Promise<any> {
        return block;
    }
}
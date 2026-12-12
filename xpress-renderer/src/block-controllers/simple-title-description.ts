import { BaseBlockController } from "./base-block";

export class SimpleTitleDescriptionBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/simple-title-description.html";
    }
}

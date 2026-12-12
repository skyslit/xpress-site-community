import { BaseBlockController } from "./base-block";

export class SimpleStatementBlockController extends BaseBlockController {
    constructor(page: any, block: any) {
        super(page, block);
    }

    getTemplateFilename(): string {
        return "blocks/simple-statement.html";
    }
}

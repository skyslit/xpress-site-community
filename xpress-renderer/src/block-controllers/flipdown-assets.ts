import { ContextData } from "../renderer";

export const FLIPDOWN_CSS = "/public/js/flipdown.min.css";
export const FLIPDOWN_JS = "/public/js/flipdown.min.js";

export function hasFlipdownAssetType(context: ContextData, type: string): boolean {
    return Boolean(
        context.headersAppend?.some((item) => item.type === type) ||
        context.bodyAppend?.some((item) => item.type === type),
    );
}

/** Loads FlipDown CSS + JS once per page (type: `flipdown`). */
export function ensureFlipdownCoreAssets(context: ContextData): void {
    if (hasFlipdownAssetType(context, "flipdown")) return;

    context.headersAppend?.push({
        type: "flipdown",
        content: `<link rel="stylesheet" href="${FLIPDOWN_CSS}" />`,
    });

    context.bodyAppend?.push({
        type: "flipdown",
        content: `<script src="${FLIPDOWN_JS}"></script>`,
    });
}

import { ContextData } from "../renderer";

export const SPLIDE_CSS = "/public/js/splide.min.css";

export function hasSplideAssetType(context: ContextData, type: string): boolean {
    return Boolean(
        context.headersAppend?.some((item) => item.type === type) ||
        context.bodyAppend?.some((item) => item.type === type),
    );
}

/** Loads Splide CSS + JS once per page render (type: `splide`). */
export function ensureSplideCoreAssets(context: ContextData): void {
    if (hasSplideAssetType(context, "splide")) return;

    context.headersAppend?.push({
        type: "splide",
        content: `<link rel="stylesheet" href="${SPLIDE_CSS}" />`,
    });

    context.bodyAppend?.push({
        type: "splide",
        content: '<script src="/public/js/splide.min.js"></script>',
    });
}

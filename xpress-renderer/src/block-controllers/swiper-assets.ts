import { ContextData } from "../renderer";

export const SWIPER_CSS = "/public/js/swiper-bundle.min.css";
export const SWIPER_JS = "/public/js/swiper-bundle.min.js";

export function hasSwiperAssetType(context: ContextData, type: string): boolean {
    return Boolean(
        context.headersAppend?.some((item) => item.type === type) ||
        context.bodyAppend?.some((item) => item.type === type),
    );
}

/** Loads Swiper bundle CSS + JS once per page (type: `swiper`). */
export function ensureSwiperCoreAssets(context: ContextData): void {
    if (hasSwiperAssetType(context, "swiper")) return;

    context.headersAppend?.push({
        type: "swiper",
        content: `<link rel="stylesheet" href="${SWIPER_CSS}" />`,
    });

    context.bodyAppend?.push({
        type: "swiper",
        content: `<script src="${SWIPER_JS}"></script>`,
    });
}

export type PrebuiltPage = {
    id: string;
    slug: string;
};

export const PREBUILT_PAGE_ID_PREFIX = 'prebuilt:';

export const PREBUILT_PAGES: PrebuiltPage[] = [
    { id: 'prebuilt:home', slug: 'home' },
    { id: 'prebuilt:products', slug: 'products' },
    { id: 'prebuilt:cart', slug: 'cart' },
    { id: 'prebuilt:checkout', slug: 'checkout' },
    { id: 'prebuilt:privacy-policy', slug: 'privacy-policy' },
    { id: 'prebuilt:terms-and-conditions', slug: 'terms-and-conditions' },
    { id: 'prebuilt:refund-policy', slug: 'refund-policy' },
    { id: 'prebuilt:shipping-policy', slug: 'shipping-policy' },
];

export function isPrebuiltPageId(pageId: string | undefined): boolean {
    return !!pageId && pageId.startsWith(PREBUILT_PAGE_ID_PREFIX);
}

export function resolvePrebuiltPageSlug(pageId: string): string | undefined {
    return PREBUILT_PAGES.find((page) => page.id === pageId)?.slug;
}

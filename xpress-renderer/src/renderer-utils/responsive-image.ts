import { getAssetUrl } from './get-asset-url';

export type ResponsiveImageIds = {
    imageId?: string | null;
    imageId_tab?: string | null;
    imageId_mobile?: string | null;
};

export type ResponsiveImageSrcs = {
    sm: string | null;
    md: string | null;
    lg: string | null;
};

export type RenderResponsiveImageOptions = {
    srcs: ResponsiveImageSrcs;
    alt?: string;
    className?: string;
    style?: string;
    loading?: string;
    ariaHidden?: boolean;
};

export function resolveResponsiveImage(
    siteId: string,
    data: ResponsiveImageIds | null | undefined,
): ResponsiveImageSrcs {
    const sm = data?.imageId_mobile || null;
    const md = data?.imageId_tab || null;
    const lg = data?.imageId || null;

    return {
        sm: sm ? getAssetUrl(siteId, String(sm)) : null,
        md: md ? getAssetUrl(siteId, String(md)) : null,
        lg: lg ? getAssetUrl(siteId, String(lg)) : null,
    };
}

function escapeAttr(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function renderResponsiveImage(options: RenderResponsiveImageOptions): string {
    const { srcs, alt = '', className, style, loading, ariaHidden } = options;
    const sm = srcs?.sm || null;
    const md = srcs?.md || null;
    const lg = srcs?.lg || null;
    const imgSrc = lg || md || sm;
    if (!imgSrc) return '';

    const hide = !lg
        ? (!md ? 'md:hidden' : !sm ? 'hidden md:block lg:hidden' : 'lg:hidden')
        : '';
    const imgClass = [hide, className].filter(Boolean).join(' ');

    const imgAttrs = [
        `src="${escapeAttr(imgSrc)}"`,
        `alt="${escapeAttr(alt)}"`,
    ];
    if (imgClass) imgAttrs.push(`class="${escapeAttr(imgClass)}"`);
    if (style) imgAttrs.push(`style="${escapeAttr(style)}"`);
    if (loading) imgAttrs.push(`loading="${escapeAttr(loading)}"`);
    if (ariaHidden) imgAttrs.push('aria-hidden="true"');

    const html = ['<picture class="contents">'];
    if (sm) html.push(`  <source media="(max-width: 767px)" srcset="${escapeAttr(sm)}" />`);
    if (md) html.push(`  <source media="(min-width: 768px) and (max-width: 1023px)" srcset="${escapeAttr(md)}" />`);
    html.push(`  <img ${imgAttrs.join(' ')} />`, '</picture>');
    return html.join('\n');
}

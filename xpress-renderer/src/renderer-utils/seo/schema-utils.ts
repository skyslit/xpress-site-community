import { ContextData } from '../../renderer';
import * as productRepository from '../../repositories/product-repository';

/**
 * Build Schema.org Organization + WebSite JSON-LD for all pages (rich results, site identity).
 */
export function buildOrganizationWebSiteSchema(baseUrl: string, site: any): object[] {
    const base = baseUrl.replace(/\/$/, '');
    const name = site.title;
    const logo = site.logoUrl || null

    const organization: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: String(name || 'Store'),
        url: base
    };
    if (logo) organization.logo = logo;

    const website: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: String(name || 'Store'),
        url: base,
        publisher: { '@type': 'Organization', name: String(name || 'Store'), url: base }
    };
    if (logo) (website.publisher as Record<string, unknown>).logo = logo;

    return [JSON.parse(JSON.stringify(organization)), JSON.parse(JSON.stringify(website))];
}

/**
 * Build Schema.org Product JSON-LD object for product-details page.
 */
export function buildProductSchema(product: any, baseUrl: string, priceCurrency: string): Record<string, unknown> {
    const base = baseUrl.replace(/\/$/, '');
    const productUrl = `${base}/products/${encodeURIComponent(String(product?.slug ?? ''))}`;
    const rawImages = Array.isArray(product?.imageUrls) ? product.imageUrls : [];
    const imageUrls = rawImages
        .map((p: any) => {
            const url = typeof p === 'string' ? p : p?.url;
            if (!url) return null;
            return url.startsWith('/') ? `${base}${url}` : url;
        })
        .filter(Boolean) as string[];

    const price = typeof product?.price === 'number' ? product.price : parseFloat(String(product?.price ?? 0)) || 0;
    const inStock = productRepository.isProductInStock(product);
    const availability = inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';

    const schema: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: String(product?.name ?? ''),
        url: productUrl,
        image: imageUrls.length > 0 ? imageUrls : undefined,
        offers: {
            '@type': 'Offer',
            url: productUrl,
            price,
            priceCurrency,
            availability,
            itemCondition: 'https://schema.org/NewCondition'
        }
    };

    const desc = (product?.description ?? '').trim();
    if (desc) schema.description = desc;

    const brand = (product?.brand ?? '').trim();
    if (brand) schema.brand = { '@type': 'Brand', name: brand };

    return schema;
}

export function attachOrganizationSchema(context: ContextData) {
    const baseUrl = `https://${context.baseDomain}`.replace(/\/$/, '');
    const orgWebsiteSchemas = buildOrganizationWebSiteSchema(baseUrl, context.site);
    let orgWebsiteJsonStr = JSON.stringify(orgWebsiteSchemas);
    orgWebsiteJsonStr = orgWebsiteJsonStr.replace(/<\/script>/gi, '<\\/script>');
    context.headersAppend.push({ type: 'organization-schema', content: `<script type="application/ld+json">${orgWebsiteJsonStr}</script>` })
}
import { ObjectId } from "mongodb";
import { ContextData } from "../renderer";
import { PageController } from "./page";
import { getDb } from "../db";
import { getPdfApiBaseUrl } from "../config";

/** Returns the xpress site domain from DB (non-custom), or first domain; used so PDF API fetches from our domain. Same pattern as getCanonicalDomain in sitemap/robots but prefers type !== 'custom'. */
function getXpressDomain(site: any): string | null {
    const domains = site?.site?.meta?.domains;
    if (!Array.isArray(domains) || domains.length === 0) return null;
    const d = domains.find((x: any) => x.type !== 'custom')?.domain || domains[0]?.domain;
    return typeof d === 'string' && d.trim() ? d.trim() : null;
}

/** Returns https origin for the request (hostname preferred, else baseDomain). Used for absolute URLs e.g. invoice. */
function getOriginUrl(hostname: string | undefined, baseDomain: string): string {
    const host = hostname || baseDomain;
    return host ? `https://${host}`.replace(/\/$/, '') : '';
}

/**
 * Extract base domain from hostname
 * Examples:
 * - subdomain.example.com -> example.com
 * - localhost -> xpress-test.in (for development)
 * - example.com -> example.com
 */
function extractBaseDomain(hostname: string | undefined): string {
    if (!hostname) {
        return '';
    }

    // Handle localhost for development
    if (hostname === 'localhost' || hostname.startsWith('localhost:')) {
        return 'xpress-test.in';
    }

    // Remove port if present
    const hostWithoutPort = hostname.split(':')[0];

    // Split by dots
    const parts = hostWithoutPort.split('.');

    // If we have at least 2 parts, take the last 2
    // For example: subdomain.example.com -> example.com
    if (parts.length >= 2) {
        return parts.slice(-2).join('.');
    }

    // Fallback: return the hostname as-is
    return hostWithoutPort;
}

export class OrderDetailsController extends PageController {
    constructor(page: any) {
        super(page);
    }

    getTemplateFilename() {
        return 'order-details.html'
    }

    async processContext(context: ContextData, args: any) {
        const hostname = args?.hostname;
        const baseDomain = extractBaseDomain(hostname);
        // Fetch order details for server-side rendering
        if (args?.orderId) {
            const order = await getDb().collection('orders').findOne({
                _id: new ObjectId(args.orderId),
                siteId: String(context.siteId)
            });

            if (order) {
                context.page.order = order;
                context.headersAppend.push({
                    type: 'meta-pixel/tracker/Purchase',
                    content: `
<script>
if (globalThis.__integrationMeta.meta_pixel === true) {
let q = new URLSearchParams(window.location.search);
if (q.get('order_placed') === 'true' || q.get('payment') === 'success') {
    fbq('track', 'Purchase', { Value: ${order.pricing.totalWithTax}, currency: 'INR' });
    history.replaceState(null, '', window.location.pathname);
    console.log('fb.Purchase');
}
}
</script>
                    `.trim()
                });

                if (order.invoiceGenerated) {
                    const xpressDomain = getXpressDomain(context.site);
                    const invoiceOrigin = xpressDomain
                        ? `https://${xpressDomain}`.replace(/\/$/, '')
                        : getOriginUrl(hostname, baseDomain);
                    if (invoiceOrigin) {
                        const updatedAtNum = order.updatedAt ? new Date(order.updatedAt).getTime() : 0;
                        const invoicePageUrl = `${invoiceOrigin}/invoice?siteId=${encodeURIComponent(order.siteId)}&orderId=${encodeURIComponent(order._id.toString())}&updatedAt=${updatedAtNum}`;
                        const pdfApiBase = getPdfApiBaseUrl();
                        const orderLabel = String(
                            (order as { orderNumber?: string }).orderNumber ?? order._id
                        ).replace(/[/\\:*?"<>|]+/g, '-');
                        const siteTitleRaw = String(context.site?.title ?? '').trim();
                        const siteTitleForFile = siteTitleRaw
                            .replace(/[/\\:*?"<>|]+/g, '-')
                            .replace(/\s+/g, '-')
                            .replace(/[^\w.-]+/g, '-')
                            .replace(/-+/g, '-')
                            .replace(/^-|-$/g, '');
                        const invoicePdfFileName = encodeURIComponent(`Invoice-${siteTitleForFile}-${orderLabel}.pdf`);
                        (context.page as any).pdfApiUrl = `${pdfApiBase}/api/v1/pdf?paperSize=A4&url=${encodeURIComponent(invoicePageUrl)}&fileName=${invoicePdfFileName}`;
                    }
                }
            }
        }
        const orderFullTitle = `Order Details | ${context.site?.title}`;
        if (context.seo) {
            context.seo.title = orderFullTitle;
            context.seo.description = 'View your order details and track your order status.';
        }

        (context.page as any).metaTitle = orderFullTitle;
        context.hideFooter = true;
        context.shouldHideBadge = true;

        return context;
    }
}
import path from 'path';
import { FONT_ROOT, FONTS } from './fonts';
import { DocumentKind, loadOrderDocumentData } from './data';
import { buildInvoice } from './invoice';
import { buildShippingLabel } from './shipping-label';
import { PAGE_SIZES } from './common';

// pdfmake exports a ready-made instance: load it with require so its methods stay bound.
import pdfmake = require('pdfmake');

pdfmake.setFonts(FONTS);
// Documents are built from the database only: no network access, and local
// file access limited to the bundled fonts.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((filePath: string) => {
    const resolved = path.resolve(filePath);
    return resolved === FONT_ROOT || resolved.startsWith(FONT_ROOT + path.sep);
});

export type { DocumentKind } from './data';
export const PAPER_SIZES = Object.keys(PAGE_SIZES);

/** Renders an order's invoice or shipping label, or returns null when the order does not exist. */
export async function renderOrderDocument(
    kind: DocumentKind,
    siteId: string,
    orderId: string,
    paperSize: string,
): Promise<Buffer | null> {
    const page = PAGE_SIZES[paperSize];
    if (!page) throw new Error(`Unsupported paper size: ${paperSize}`);
    const data = await loadOrderDocumentData(kind, siteId, orderId);
    if (!data) return null;
    const definition = kind === 'invoice' ? buildInvoice(data, page) : buildShippingLabel(data, page);
    return pdfmake.createPdf(definition).getBuffer();
}

/**
 * Reads which document an /api/v1/pdf `url` asks for: the storefront's
 * /invoice or /shipping-label page with siteId and orderId in its query.
 */
export function parseOrderDocumentUrl(url: string): { kind: DocumentKind; siteId: string; orderId: string } | null {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    const pathname = parsed.pathname.replace(/\/+$/, '');
    const kind: DocumentKind | null = pathname === '/invoice' ? 'invoice' : pathname === '/shipping-label' ? 'shipping-label' : null;
    const siteId = (parsed.searchParams.get('siteId') || '').trim();
    const orderId = (parsed.searchParams.get('orderId') || '').trim();
    if (!kind || !/^[a-f\d]{24}$/i.test(siteId) || !/^[a-f\d]{24}$/i.test(orderId)) return null;
    return { kind, siteId, orderId };
}

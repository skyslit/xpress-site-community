import { ObjectId } from 'mongodb';
import sharp from 'sharp';
import { getDb } from '../db';
import { getMediaStorage } from '../lib/storage';

export type DocumentKind = 'invoice' | 'shipping-label';

export type LabelItem = { name: string; quantity: number; productCode: string | null };

/** What the invoice and shipping label need. */
export type OrderDocumentData = {
    order: any;
    site: any;
    storeName: string;
    currencySymbol: string;
    storeAddress: Record<string, any>;
    mainBranch: any;
    /** PNG data URL of the store logo, when there is one we can read. */
    logo: string | null;
    labelItems: LabelItem[];
};

const INDIA_CURRENCY_SYMBOL = '₹';

function logoStorageKey(siteId: string, site: any): string | null {
    const raw = site?.site?.headers?.contents?.logo;
    if (raw && typeof raw === 'object' && typeof raw.imageId === 'string' && raw.imageId.trim()) {
        const imageId = raw.imageId.trim();
        return imageId.startsWith('defl-')
            ? `default-images/${imageId.slice('defl-'.length)}`
            : `${siteId}/${imageId}`;
    }
    // A logo saved as a URL: only our own media URLs (…/<siteId|default-images>/<id>)
    // are read, from storage; nothing is fetched over the network.
    if (typeof raw === 'string' && raw.trim()) {
        const match = raw.trim().match(/\/([a-f\d]{24}|default-images)\/([\w.-]+)(?:[?#].*)?$/i);
        if (match && (match[1] === siteId || match[1] === 'default-images')) return `${match[1]}/${match[2]}`;
    }
    return null;
}

async function loadLogo(siteId: string, site: any): Promise<string | null> {
    const key = logoStorageKey(siteId, site);
    if (!key) return null;
    try {
        const source = await getMediaStorage().getBuffer(key);
        // pdfmake embeds PNG and JPEG only; store logos are usually WebP.
        const png = await sharp(source)
            .resize({ height: 160, withoutEnlargement: true })
            .png()
            .toBuffer();
        return `data:image/png;base64,${png.toString('base64')}`;
    } catch (error) {
        console.warn(`PDF: store logo ${key} could not be read`, error);
        return null;
    }
}

async function loadLabelItems(siteId: string, order: any): Promise<LabelItem[]> {
    const rawItems = Array.isArray(order.items)
        ? order.items
        : Array.isArray(order.orderItems)
            ? order.orderItems
            : [];
    const idsNeedingLookup = rawItems
        .filter((item: any) => {
            const code = item?.normalizedProduct?.productCode ?? item?.productCode;
            return !String(code ?? '').trim() && item?.productId && ObjectId.isValid(String(item.productId));
        })
        .map((item: any) => new ObjectId(String(item.productId)));
    const productCodes: Record<string, string> = {};
    if (idsNeedingLookup.length > 0) {
        const products = await getDb().collection('products')
            .find({ _id: { $in: idsNeedingLookup }, siteId })
            .project({ productCode: 1 })
            .toArray();
        for (const product of products) {
            const code = String((product as any).productCode ?? '').trim();
            if (code) productCodes[product._id.toString()] = code;
        }
    }
    return rawItems.map((item: any) => {
        const productCode = String(
            item?.normalizedProduct?.productCode ?? item?.productCode ?? productCodes[String(item?.productId)] ?? ''
        ).trim();
        return {
            name: String(item?.name ?? '').trim() || 'Item',
            quantity: Number(item?.quantity) || 0,
            productCode: productCode || null,
        };
    });
}

/** Loads one order's document data, or null when the site or order does not exist. */
export async function loadOrderDocumentData(
    kind: DocumentKind,
    siteId: string,
    orderId: string,
): Promise<OrderDocumentData | null> {
    if (!ObjectId.isValid(siteId) || !ObjectId.isValid(orderId)) return null;
    const db = getDb();
    const [site, order, deliverySettings] = await Promise.all([
        db.collection('sites').findOne({ _id: new ObjectId(siteId), isDeleted: { $ne: true } }),
        db.collection('orders').findOne({ _id: new ObjectId(orderId), siteId }),
        db.collection('delivery-settings').findOne({ siteId }),
    ]);
    if (!site || !order) return null;

    const branches: any[] = Array.isArray((site as any)?.site?.branches) ? (site as any).site.branches : [];
    const storeAddress = deliverySettings?.storeAddress;

    return {
        order,
        site,
        storeName: String((site as any).title || '').trim() || 'Store',
        currencySymbol: String((site as any)?.meta?.currencySymbol || '').trim() || INDIA_CURRENCY_SYMBOL,
        storeAddress: storeAddress && typeof storeAddress === 'object' ? storeAddress : {},
        mainBranch: branches.find((b) => b?.slug === 'main') || branches[0] || null,
        logo: kind === 'invoice' ? await loadLogo(siteId, site) : null,
        labelItems: kind === 'shipping-label' ? await loadLabelItems(siteId, order) : [],
    };
}

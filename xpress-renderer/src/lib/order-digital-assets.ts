import { ObjectId } from 'mongodb';
import { getDb } from '../db';
import { sendTemplatedEmail } from './aws-ses';
import { escapeHtml, escapeHtmlAttr } from '../renderer-utils/render-markdown';
import { logCaught } from './story-log';

const ORDER_DIGITAL_ASSETS_COLLECTION = 'orderDigitalAssets';
const PRODUCT_DIGITAL_ASSETS_COLLECTION = 'productDigitalAssets';
const MAX_DIGITAL_DOWNLOAD_EMAILS = 3;

type DigitalLink = { label: string; url: string };

type OrderDigitalAssetItem = {
    productId: string;
    optionSlug: string | null;
    productName: string;
    optionTitle: string | null;
    links: DigitalLink[];
};

export function canDigitalAccess(order: any): boolean {
    return (
        order.paymentStatus === 'paid' &&
        order.status !== 'cancelled' &&
        order.status !== 'refunded'
    );
}

function serializeLinks(raw: unknown): DigitalLink[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .map((link: any) => ({
            label: typeof link?.label === 'string' ? link.label.trim() : '',
            url: typeof link?.url === 'string' ? link.url.trim() : '',
        }))
        .filter((link: DigitalLink) => link.label && link.url);
}

async function copyItemsFromProductDigitalAssets(order: any): Promise<OrderDigitalAssetItem[]> {
    const digitalItems = (order?.items || []).filter((item: any) => item.isDigital === true);
    if (digitalItems.length === 0) return [];

    const siteId = String(order.siteId);
    const productIds = [...new Set(digitalItems.map((item: any) => String(item.productId)))];
    const assets = await getDb()
        .collection(PRODUCT_DIGITAL_ASSETS_COLLECTION)
        .find({ siteId, productId: { $in: productIds } })
        .toArray();

    const assetsByProductId = new Map<string, any>();
    for (const asset of assets) {
        const productId = String(asset.productId);
        if (!assetsByProductId.has(productId)) {
            assetsByProductId.set(productId, asset);
        }
    }

    const seen = new Set<string>();
    const items: OrderDigitalAssetItem[] = [];

    for (const line of digitalItems) {
        const productId = String(line.productId);
        if (seen.has(productId)) continue;
        seen.add(productId);

        items.push({
            productId,
            optionSlug: null,
            productName: line.name,
            optionTitle: null,
            links: serializeLinks(assetsByProductId.get(productId)?.links),
        });
    }

    return items;
}

export async function getOrderDigitalAsset(args: {
    siteId: string;
    orderId: string;
    productId: string;
}): Promise<OrderDigitalAssetItem | null> {
    const doc = await getDb().collection(ORDER_DIGITAL_ASSETS_COLLECTION).findOne({
        siteId: args.siteId,
        orderId: args.orderId,
    });
    if (!doc) return null;

    return (
        doc.items.find((item: OrderDigitalAssetItem) => item.productId === args.productId) ?? null
    );
}

export async function snapshotOrderDigitalAssets(order: any): Promise<void> {
    try {
        const items = await copyItemsFromProductDigitalAssets(order);
        if (items.length === 0) return;

        const siteId = String(order.siteId);
        const orderId = String(order._id);
        const now = new Date();
        await getDb().collection(ORDER_DIGITAL_ASSETS_COLLECTION).updateOne(
            { siteId, orderId },
            {
                $setOnInsert: {
                    siteId,
                    orderId,
                    items,
                    emailSentCount: 0,
                    emailSentAt: null,
                    emailMessageId: null,
                    createdAt: now,
                    updatedAt: now,
                },
            },
            { upsert: true }
        );
    } catch (error) {
        logCaught('Snapshot digital assets failed', error, {
            orderId: order?._id ? String(order._id) : undefined,
        }, { siteId: order?.siteId ? String(order.siteId) : null });
        throw error;
    }
}

export async function sendDigitalDownloadEmail(args: {
    siteId: string;
    orderId: string;
}): Promise<string | null> {
    const { siteId, orderId } = args;
    const db = getDb();

    const order = await db.collection('orders').findOne({
        _id: new ObjectId(orderId),
        siteId,
    });
    if (!order || !canDigitalAccess(order)) return null;

    const snapshot = await db.collection(ORDER_DIGITAL_ASSETS_COLLECTION).findOne({
        siteId,
        orderId,
    });
    if (!snapshot?.items?.length) return null;

    const allLinks = snapshot.items.flatMap((item: OrderDigitalAssetItem) => item.links);
    if (allLinks.length === 0) return null;

    const customerEmail = order.customerInfo?.email?.trim();
    if (!customerEmail) return null;

    const emailSentCount = Number(snapshot.emailSentCount) || 0;
    if (emailSentCount >= MAX_DIGITAL_DOWNLOAD_EMAILS) return null;

    const site = await db.collection('sites').findOne({ _id: new ObjectId(siteId) });
    if (!site) return null;

    const companyName = site.companyName || site.meta?.businessName || 'Your Store';
    const mainBranch =
        site.site?.branches?.find((b: any) => b.slug === 'main') || site.site?.branches?.[0];
    let contactEmail = mainBranch?.meta?.contact?.email || '';
    if (!contactEmail) {
        const createdById = site.createdBy;
        if (createdById && typeof createdById === 'string') {
            const user = await db.collection('users').findOne({ _id: new ObjectId(createdById) });
            contactEmail = user?.email || '';
        }
    }

    const downloadsHtml = snapshot.items
        .map((item: OrderDigitalAssetItem) => {
            const title = item.optionTitle
                ? `${escapeHtml(item.productName)} (${escapeHtml(item.optionTitle)})`
                : escapeHtml(item.productName);
            const linksHtml = item.links
                .map(
                    (link) =>
                        `<div class="download-link"><a href="${escapeHtmlAttr(link.url)}">${escapeHtml(link.label)}</a></div>`
                )
                .join('');
            if (!linksHtml) return '';
            return `<div class="download-item"><div class="item-name">${title}</div>${linksHtml}</div>`;
        })
        .join('');

    const downloadsText = snapshot.items
        .map((item: OrderDigitalAssetItem) => {
            const title = item.optionTitle
                ? `${item.productName} (${item.optionTitle})`
                : item.productName;
            const lines = item.links.map((link) => `- ${link.label}: ${link.url}`).join('\n');
            if (!lines) return '';
            return `${title}\n${lines}`;
        })
        .filter(Boolean)
        .join('\n\n');

    const subject = `Your downloads are ready ${companyName} - Order ${order.orderNumber}`;
    const messageId = await sendTemplatedEmail(
        siteId,
        'digital-downloads',
        {
            companyName,
            orderNumber: order.orderNumber,
            customerName: order.customerInfo?.name || '',
            contactEmail,
            downloadsHtml,
            downloadsText,
        },
        customerEmail,
        subject,
        `${companyName} <orders@xpress.site>`,
        contactEmail
    );

    await db.collection(ORDER_DIGITAL_ASSETS_COLLECTION).updateOne(
        { siteId, orderId, emailSentCount: { $lt: MAX_DIGITAL_DOWNLOAD_EMAILS } },
        {
            $inc: { emailSentCount: 1 },
            $set: {
                emailSentAt: new Date(),
                emailMessageId: messageId,
                updatedAt: new Date(),
            },
        }
    );

    return messageId;
}

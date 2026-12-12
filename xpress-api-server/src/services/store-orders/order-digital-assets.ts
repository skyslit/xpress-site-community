import { ObjectId } from 'mongodb';
import { getDb } from '../../db'
import { escapeHtml, escapeHtmlAttr } from '../../lib/escape-html'
import { sendTemplatedEmail } from '../../lib/send-templated-email'

const ORDER_DIGITAL_ASSETS_COLLECTION = 'orderDigitalAssets';
const MAX_DIGITAL_DOWNLOAD_EMAILS = 3;

type OrderDigitalAssetItem = {
    productName: string;
    optionTitle: string | null;
    links: { label: string; url: string }[];
};

function canDigitalAccess(order: any): boolean {
    return (
        order.paymentStatus === 'paid' &&
        order.status !== 'cancelled' &&
        order.status !== 'refunded'
    );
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
        [],
        true,
        siteId,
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

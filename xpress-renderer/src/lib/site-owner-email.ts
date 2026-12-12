import { getDb } from '../db';
import { formatDateIndia } from './format-date-india';
import { sendTemplatedEmail } from './aws-ses';
import { ObjectId } from 'mongodb';
import { Expo } from 'expo-server-sdk';
import moment from 'moment';
import { logCaught, logInfo } from './story-log';
import { escapeHtml } from '../renderer-utils/render-markdown';
import { getStoreCountry } from './store-currency';

interface SiteOwnerEmailData {
  orderId: string;
  siteId: string;
  origin: string;
}

interface OrderDocument {
  _id: ObjectId;
  siteId: string;
  origin: string;
  orderNumber: string;
  customerInfo: {
    name: string;
    email: string;
    phone: string;
    secondaryPhone?: string;
  };
  deliveryAddress: {
    name: string;
    address: string;
    city: string;
    state: string;
    pinCode: string;
    phone: string;
    secondaryPhone?: string;
  };
  paymentMethod: {
    type: string;
    name: string;
  };
  items: Array<{
    name: string;
    price: number;
    quantity: number;
    total: number;
    extras?: {
      customisation?: string;
      [key: string]: any;
    };
  }>;
  pricing: {
    subtotal: number;
    shipping: number;
    tax: number;
    total: number;
  };
  status: string;
  paymentStatus: string;
  orderDate: Date;
}

interface SiteDocument {
  _id: ObjectId;
  companyName?: string;
  site: {
    branches: Array<{
      meta: {
        contact: {
          email: string;
        };
        address: {
          addressLine1: string;
          addressLine2?: string;
          city: string;
          state: string;
          pin: string;
        };
      };
      slug: string;
    }>;
  };
  meta?: {
    businessName?: string;
    currencySymbol?: string;
  };
  access?: Array<{
    email: string;
  }>;
  createdBy: string;
}

interface SiteOwnerPushNotificationOptions {
  siteId: string;
  orderId?: string;
  title: string;
  body: string;
  ticketType: string;
  sound?: string;
  channelId?: string;
  productId?: string;
  productName?: string;
}

export async function sendPushNotificationsToSiteUsers(
  site: SiteDocument,
  options: SiteOwnerPushNotificationOptions
): Promise<void> {
  const db = getDb();
  const { siteId, orderId, title, body, ticketType, sound, channelId, productId, productName } = options;

  const siteusersEmail = (site.access || [])
    .map((user: any) => user.email)
    .filter((email: string) => email && typeof email === 'string' && email.trim() !== '');

  const siteUsers =
    siteusersEmail.length > 0
      ? await db.collection('users').find({ email: { $in: siteusersEmail } }).toArray()
      : [];

  const tokens =
    siteUsers.length > 0
      ? await db.collection('device_tokens').find({
          userId: { $in: siteUsers.map((c) => String(c._id)) },
        }).toArray()
      : [];

  if (tokens.length === 0) {
    logInfo('Push notification skipped', { orderId, ticketType, reason: 'no device tokens' }, { siteId });
    return;
  }

  try {
    const expo = new Expo();
    const validTokens = tokens.filter((token) => {
      if (!token || !token.token || typeof token.token !== 'string') {
        console.warn('[NOTIFICATION] Skipping invalid token:', token);
        return false;
      }
      return Expo.isExpoPushToken(token.token);
    });

    if (validTokens.length === 0) {
      console.warn('[NOTIFICATION] No valid Expo push tokens found for site users');
      return;
    }

    const messages = validTokens.map((token) => {
      const message: {
        to: string;
        title: string;
        body: string;
        data: {
          siteId: string;
          orderId: string;
          productId: string;
          productName: string;
          ticketType: string;
        };
        sound?: string;
        channelId?: string;
      } = {
        to: token.token,
        title,
        body,
        data: {
          siteId,
          orderId: orderId ?? '',
          productId: productId ?? '',
          productName: productName ?? '',
          ticketType,
        },
      };
      if (sound) message.sound = sound;
      if (channelId) message.channelId = channelId;
      return message;
    });

    const chunks = expo.chunkPushNotifications(messages);
    const tickets: any[] = [];
    let chunkErrors = 0;

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
      const chunk = chunks[chunkIndex];
      try {
        const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      } catch (err) {
        chunkErrors++;
        logCaught('Push notification failed', err, { orderId, ticketType, chunk: chunkIndex + 1 }, { siteId });
      }
    }

    if (tickets.length === 0) {
      return;
    }

    const errorTickets = tickets.filter((ticket) => ticket.status === 'error');
    const successTickets = tickets.filter((ticket) => ticket.status === 'ok');

    if (errorTickets.length > 0) {
      const first = errorTickets[0] as { message?: string; details?: { error?: string } };
      logCaught('Push notification failed', new Error(first?.message || first?.details?.error || 'Push ticket failed'), {
        orderId,
        ticketType,
        count: errorTickets.length,
      }, { siteId });
    }

    if (successTickets.length > 0) {
      logInfo('Push notification sent', { orderId, ticketType, count: successTickets.length }, { siteId });
    }

    const ticketDocs = tickets.map((ticket) => ({
      orderId,
      siteUserIds: siteUsers.map((c) => String(c._id)),
      ticket,
      siteId,
      type: ticketType,
      createdAt: moment.utc().toDate(),
    }));

    try {
      await db.collection('notification_tickets').insertMany(ticketDocs);
    } catch (dbError) {
      logCaught('Push notification tickets failed', dbError, { orderId, ticketType }, { siteId });
    }
  } catch (pushError) {
    logCaught('Push notification failed', pushError, { orderId, ticketType }, { siteId });
  }
}

/**
 * Send new order notification email to site owner
 * @param orderId - MongoDB ObjectId of the order
 * @param siteId - MongoDB ObjectId of the site
 * @param origin - Origin URL for links
 */
export const sendSiteOwnerOrderNotification = async ({ orderId, siteId, origin }: SiteOwnerEmailData): Promise<string> => {
  try {
    const db = getDb();

    // Fetch order details
    const order = await db.collection('orders').findOne({
      _id: new ObjectId(orderId),
      siteId
    }) as OrderDocument | null;

    if (!order) {
      throw new Error('Order not found');
    }

    // Fetch site details
    const site = await db.collection('sites').findOne({
      _id: new ObjectId(siteId)
    }) as SiteDocument | null;

    if (!site) {
      throw new Error('Site not found');
    }

    // Get main branch (needed for company name and email)
    const mainBranch = site.site?.branches?.find(branch => branch.slug === 'main') || site.site?.branches?.[0];
    if (!mainBranch) {
      throw new Error('Main branch not found');
    }

    // Get company name (needed for push notifications)
    const companyName = site.companyName || site.meta?.businessName || 'Your Store';
    const currencySymbol = getStoreCountry(site).currencySymbol;

    // Send push notifications FIRST (they don't require email)
    await sendPushNotificationsToSiteUsers(site, {
      siteId,
      orderId,
      title: 'New Order Received',
      body: `New order received for ${companyName} - ${order.orderNumber}`,
      ticketType: 'new_order_received',
      sound: 'shopify_sale_mono.wav',
      channelId: 'custom-sound-channel-v3',
    });

    const user = await db.collection('users').findOne({ _id: new ObjectId(site.createdBy) });
    if (!user) {
      throw new Error('User not found');
    }

    const siteOwnerEmail = user?.email;
    const businessAddress = mainBranch.meta?.address
      ? `${mainBranch.meta.address.addressLine1 || ''}, ${mainBranch.meta.address.city || ''}, ${mainBranch.meta.address.state || ''} ${mainBranch.meta.address.pin || ''}`.replace(/\s+,/g, ',').trim()
      : '';

    const formatDate = (date: Date) => formatDateIndia(date);

    // Calculate item totals and format items HTML
    const itemsWithTotals = (order.items || []).map(item => ({
      ...item,
      total: (item.price || 0) * (item.quantity || 0)
    }));

    // Format items as HTML
    const itemsHtml = itemsWithTotals.map(item => {
      const customization = item.extras?.customisation;
      const otherExtras = item.extras ? Object.entries(item.extras).filter(([key]) => key !== 'customisation' && key !== 'optionSlug') : [];
      
      return `
      <div class="order-item">
        <div class="item-info">
          <div class="item-name">${item.name}</div>
          <div class="item-details">Quantity: ${item.quantity} | Price: ${currencySymbol}${item.price}</div>
          ${customization ? `<div class="item-customization" style="margin-top: 8px; padding: 8px; background-color: #f5f5f5; border-radius: 4px; font-size: 13px; color: #666;">
            <strong>Customization:</strong> ${customization}
          </div>` : ''}
          ${otherExtras.length > 0 ? `<div class="item-extras" style="margin-top: 4px; font-size: 12px; color: #888;">
            ${otherExtras.map(([key, value]) => `<div>${key}: ${String(value)}</div>`).join('')}
          </div>` : ''}
        </div>
        <div class="item-price">${currencySymbol}${item.total.toFixed(2)}</div>
      </div>
    `;
    }).join('');

    // Format items as text
    const itemsText = itemsWithTotals.map(item => {
      const customization = item.extras?.customisation;
      const otherExtras = item.extras ? Object.entries(item.extras).filter(([key]) => key !== 'customisation' && key !== 'optionSlug') : [];
      
      let itemText = `- ${item.name}\n  Quantity: ${item.quantity}\n  Price: ${currencySymbol}${item.price}\n  Total: ${currencySymbol}${item.total.toFixed(2)}`;
      
      if (customization) {
        itemText += `\n  Customization: ${customization}`;
      }
      
      if (otherExtras.length > 0) {
        itemText += '\n' + otherExtras.map(([key, value]) => `  ${key}: ${String(value)}`).join('\n');
      }
      
      return itemText;
    }).join('\n\n');

    const customerSecondaryPhone = order.customerInfo.secondaryPhone;
    const deliverySecondaryPhone = order.deliveryAddress.secondaryPhone;

    // Prepare email data
    const emailData = {
      // Order info
      orderNumber: order.orderNumber,
      orderDate: formatDate(order.orderDate),
      status: order.status,
      paymentMethod: order.paymentMethod.name,
      paymentStatus: order.paymentStatus,

      // Customer info
      customerName: order.customerInfo.name,
      customerEmail: order.customerInfo.email,
      customerPhone: order.customerInfo.phone,
      customerSecondaryPhoneRow: customerSecondaryPhone
        ? `<p><strong>Alternate Phone:</strong> ${escapeHtml(customerSecondaryPhone)}</p>`
        : '',
      customerSecondaryPhoneRowText: customerSecondaryPhone ? `\nAlternate Phone: ${customerSecondaryPhone}` : '',

      // Delivery info
      deliveryName: order.deliveryAddress.name,
      deliveryPhone: order.deliveryAddress.phone,
      deliverySecondaryPhoneRow: deliverySecondaryPhone
        ? `<p><strong>Alternate Phone:</strong> ${escapeHtml(deliverySecondaryPhone)}</p>`
        : '',
      deliverySecondaryPhoneRowText: deliverySecondaryPhone ? `\nAlternate Phone: ${deliverySecondaryPhone}` : '',
      deliveryAddress: order.deliveryAddress.address,
      deliveryCity: order.deliveryAddress.city,
      deliveryState: order.deliveryAddress.state,
      deliveryPinCode: order.deliveryAddress.pinCode,

      // Pricing
      currencySymbol,
      subtotal: order.pricing.subtotal.toFixed(2),
      shipping: order.pricing.shipping.toFixed(2),
      tax: order.pricing.tax.toFixed(2),
      total: order.pricing.total.toFixed(2),

      // Formatted sections (HTML and text)
      items: itemsHtml,
      itemsText: itemsText,

      // Company info
      companyName,
      siteOwnerEmail,
      businessAddress,
      orderUrl: `${origin}/store/orders?orderId=${orderId}`,
      adminOrderUrl: `${origin}/store/orders?orderId=${orderId}`
    };

    // Send email to site owner (optional - don't fail if email is missing)
    if (!siteOwnerEmail || typeof siteOwnerEmail !== 'string' || siteOwnerEmail.trim() === '') {
      console.warn(`[EMAIL] Site owner email is missing for siteId: ${siteId}, orderId: ${orderId}. Skipping email notification. Push notifications were sent successfully.`);
      // Return a placeholder since email wasn't sent, but push notifications succeeded
      return 'email-skipped-no-address';
    }

    try {
      // Subject line for site owner notification
      const subject = `🛍️ New Order Received - ${order.orderNumber} - ${companyName}`;

      // Send email to site owner
      const messageId = await sendTemplatedEmail(
        siteId,
        'site-owner-order-notification',
        emailData as any,
        siteOwnerEmail,
        subject,
        `${companyName} <orders@xpress.site>`,
        siteOwnerEmail,
        false
      );

      logInfo('Site owner order email sent', { orderId, messageId }, { siteId });
      return messageId;
    } catch (emailError) {
      logCaught('Site owner order email failed', emailError, { orderId }, { siteId });
      // Don't throw - push notifications were already sent successfully
      // Return a placeholder to indicate email failed but function completed
      return 'email-failed';
    }

  } catch (error) {
    logCaught('Site owner order email failed', error, { orderId }, { siteId });
    throw new Error(`Failed to send site owner notification: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

/**
 * Send site owner order notification (convenience function)
 * @param orderId - MongoDB ObjectId of the order
 * @param siteId - MongoDB ObjectId of the site
 * @param origin - Origin URL for links
 */
export const sendNewOrderNotificationToSiteOwner = async (orderId: string, siteId: string, origin: string): Promise<string> => {
  return sendSiteOwnerOrderNotification({ orderId, siteId, origin });
};

export type SiteOwnerCancellationEmailType = 'cancelled' | 'requested';

export interface SiteOwnerCancellationEmailOptions {
  orderId: string;
  siteId: string;
  origin: string;
  type: SiteOwnerCancellationEmailType;
  cancellationReason: string;
}

function buildSiteOwnerCancellationCopy(type: SiteOwnerCancellationEmailType) {
  if (type === 'cancelled') {
    return {
      headline: 'Order cancelled by customer',
      badgeLabel: 'Order cancelled',
      introMessage:
        'A customer has cancelled their order on your storefront. Review the details below. If payment was received, process any refund if required.',
      pushTitle: 'Order cancelled',
      pushBody: (orderNumber: string, companyName: string) =>
        `Order #${orderNumber} was cancelled by a customer at ${companyName}.`,
      ticketType: 'order_cancelled_by_customer',
    };
  }

  return {
    headline: 'Cancellation requested by customer',
    badgeLabel: 'Cancellation requested',
    introMessage:
      'A customer has requested to cancel this order. Please review the reason and confirm cancellation in your store app if you approve the request.',
    pushTitle: 'Cancellation requested',
    pushBody: (orderNumber: string, companyName: string) =>
      `A customer requested to cancel order #${orderNumber} at ${companyName}.`,
    ticketType: 'order_cancellation_requested',
  };
}

export const sendCancellationNotificationToSiteOwner = async ({
  orderId,
  siteId,
  origin,
  type,
  cancellationReason,
}: SiteOwnerCancellationEmailOptions): Promise<string> => {
  try {
    const db = getDb();

    const order = (await db.collection('orders').findOne({
      _id: new ObjectId(orderId),
      siteId,
    })) as OrderDocument | null;

    if (!order) {
      throw new Error('Order not found');
    }

    const site = (await db.collection('sites').findOne({
      _id: new ObjectId(siteId),
    })) as SiteDocument | null;

    if (!site) {
      throw new Error('Site not found');
    }

    const mainBranch = site.site?.branches?.find((branch) => branch.slug === 'main') || site.site?.branches?.[0];
    if (!mainBranch) {
      throw new Error('Main branch not found');
    }

    const companyName = site.companyName || site.meta?.businessName || 'Your Store';
    const currencySymbol = getStoreCountry(site).currencySymbol;

    const copy = buildSiteOwnerCancellationCopy(type);
    await sendPushNotificationsToSiteUsers(site, {
      siteId,
      orderId,
      title: copy.pushTitle,
      body: copy.pushBody(order.orderNumber, companyName),
      ticketType: copy.ticketType,
      sound: 'default',
      channelId: 'general-notification-channel',
    });

    // Fetch site owner email
    const user = await db.collection('users').findOne({ _id: new ObjectId(site.createdBy) });
    if (!user) {
      throw new Error('User not found');
    }

    const siteOwnerEmail = user?.email;
    const businessAddress = mainBranch.meta?.address
      ? `${mainBranch.meta.address.addressLine1 || ''}, ${mainBranch.meta.address.city || ''}, ${mainBranch.meta.address.state || ''} ${mainBranch.meta.address.pin || ''}`
          .replace(/\s+,/g, ',')
          .trim()
      : '';

    const formatDate = (date: Date) => formatDateIndia(date);

    const total =
      (order.pricing as any)?.totalWithTax ?? order.pricing?.total ?? order.pricing.subtotal;

    const normalizedOrigin = origin.replace(/\/$/, '');
    const emailData = {
      companyName,
      businessAddress,
      orderNumber: order.orderNumber,
      orderDate: formatDate(order.orderDate),
      orderStatus: order.status,
      paymentStatus: order.paymentStatus,
      currencySymbol,
      total: Number(total).toFixed(2),
      customerName: order.customerInfo.name,
      customerEmail: order.customerInfo.email,
      customerPhone: order.customerInfo.phone,
      cancellationReason: cancellationReason || 'Not specified',
      headline: copy.headline,
      badgeLabel: copy.badgeLabel,
      introMessage: copy.introMessage,
      adminOrderUrl: `${normalizedOrigin}/store/orders?orderId=${orderId}`,
    };

    if (!siteOwnerEmail || siteOwnerEmail.trim() === '') {
      console.warn(`[EMAIL] Site owner email missing for cancellation notification. siteId=${siteId}, orderId=${orderId}`);
      return 'email-skipped-no-address';
    }

    const subject =
      type === 'cancelled'
        ? `Order cancelled by customer - ${order.orderNumber} - ${companyName}`
        : `Cancellation requested - ${order.orderNumber} - ${companyName}`;

    const messageId = await sendTemplatedEmail(
      siteId,
      'site-owner-cancellation-notification',
      emailData as any,
      siteOwnerEmail,
      subject,
      `${companyName} <orders@xpress.site>`,
      null,
      false
    );

    logInfo('Cancellation merchant email sent', { orderId, messageId }, { siteId });
    return messageId;
  } catch (error) {
    logCaught('Cancellation merchant email failed', error, { orderId }, { siteId });
    throw error;
  }
};


import { ObjectId } from 'mongodb';
import { getDb } from '../db';
import { formatDateIndia } from './format-date-india';
import { sendTemplatedEmail } from './aws-ses';
import { logInfo } from './story-log';
import { escapeHtml } from '../renderer-utils/render-markdown';
import { getStoreCountry } from './store-currency';

interface OrderEmailData {
  orderId: string;
  siteId: string;
  origin: string;
  status?: string;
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
    shipping?: number;
    deliveryFee?: number;
    tax: number;
    total?: number;
    totalWithTax?: number;
    paymentFee?: number;
    paymentExtraCharge?: number;
    codExtraCharge?: number;
    discount?: number;
    amountDueNow?: number;
    payOnDeliveryAmount?: number;
  };
  coupons?: Array<{
    code?: string;
    discountType?: string;
    discountAmount?: number;
  }>;
  status: string;
  paymentStatus: string;
  orderDate: Date;
  confirmedDate?: Date | null;
  shippedDate?: Date | null;
  deliveredDate?: Date | null;
  shippingSettings?: {
    courier?: string;
    trackingId?: string;
  };
}

interface SiteDocument {
  _id: ObjectId;
  companyName?: string;
  site?: {
    branches?: Array<{
      meta?: {
        contact?: { email?: string };
        address?: {
          addressLine1?: string;
          addressLine2?: string;
          city?: string;
          state?: string;
          pin?: string;
        };
      };
      slug?: string;
    }>;
  };
  meta?: {
    businessName?: string;
    currencySymbol?: string;
  };
  createdBy: string;
}

const formatOrderCouponDetail = (
  coupon: {
    discountType?: string;
    discountAmount?: number;
  },
  currencySymbol: string
): string => {
  const amount = Number(coupon?.discountAmount);
  if (!Number.isFinite(amount)) return '';
  if (coupon.discountType === 'percentage') return `${amount}% off`;
  if (coupon.discountType === 'fixed') return `${currencySymbol}${amount.toFixed(2)} off`;
  return '';
};

/** Order summary blocks aligned with order-details.html pricing sidebar. */
const buildOrderSummaryEmailBlocks = (order: OrderDocument, currencySymbol: string) => {
  const pricing = order.pricing;
  const paymentStatus = order.paymentStatus || '';

  const subtotal = Number(pricing.subtotal ?? 0);
  const shipping = Number(pricing.shipping ?? pricing.deliveryFee ?? 0);
  const tax = Number(pricing.tax ?? 0);
  const total = Number(pricing.totalWithTax ?? pricing.total ?? 0);

  const paymentFee = Number(
    pricing.paymentFee ?? pricing.paymentExtraCharge ?? pricing.codExtraCharge ?? 0
  );
  const discount = Number(pricing.discount ?? 0);

  const amountDueNow = Number(pricing.amountDueNow ?? 0);
  const payOnDeliveryAmount = Number(pricing.payOnDeliveryAmount ?? 0);
  const showPaymentSplit =
    (paymentStatus === 'pending' || paymentStatus === 'partially_paid') &&
    (amountDueNow > 0 || payOnDeliveryAmount > 0);

  const orderCoupons = Array.isArray(order.coupons)
    ? order.coupons.filter((c) => c && typeof c === 'object' && String(c.code ?? '').trim())
    : [];

  let pricingExtraRows = '';
  let pricingExtraRowsText = '';

  if (paymentFee > 0) {
    pricingExtraRows += `
            <div class="pricing-row">
                <span>Payment Method Fee:</span>
                <span>${currencySymbol}${paymentFee.toFixed(2)}</span>
            </div>`;
    pricingExtraRowsText += `Payment Method Fee: ${currencySymbol}${paymentFee.toFixed(2)}\n`;
  }

  if (discount > 0) {
    pricingExtraRows += `
            <div class="pricing-row discount">
                <span>Discount:</span>
                <span>−${currencySymbol}${discount.toFixed(2)}</span>
            </div>`;
    pricingExtraRowsText += `Discount: −${currencySymbol}${discount.toFixed(2)}\n`;
  }

  let couponsSection = '';
  let couponsSectionText = '';

  if (orderCoupons.length > 0) {
    const heading = orderCoupons.length > 1 ? 'Coupons applied' : 'Coupon applied';
    const couponLinesHtml = orderCoupons
      .map((coupon) => {
        const code = String(coupon.code ?? '').trim();
        const detail = formatOrderCouponDetail(coupon, currencySymbol);
        return `<div class="pricing-row"><span>${code}</span><span style="color:#6c757d;font-size:14px;">${detail ? `(${detail})` : ''}</span></div>`;
      })
      .join('');
    const couponLinesText = orderCoupons
      .map((coupon) => {
        const code = String(coupon.code ?? '').trim();
        const detail = formatOrderCouponDetail(coupon, currencySymbol);
        return detail ? `${code} (${detail})` : code;
      })
      .join('\n');

    couponsSection = `
            <div class="coupons-section">
                <p>${heading}</p>
                ${couponLinesHtml}
            </div>`;
    couponsSectionText = `${heading}\n${couponLinesText}\n\n`;
  }

  let paymentBreakdown = '';
  let paymentBreakdownText = '';

  if (showPaymentSplit) {
    let rowsHtml = '';
    let rowsText = '';

    if (amountDueNow > 0) {
      rowsHtml += `
                    <div class="payment-breakdown-row paid-now">
                        <span>Paid now (online):</span>
                        <span>${currencySymbol}${amountDueNow.toFixed(2)}</span>
                    </div>`;
      rowsText += `Paid now (online): ${currencySymbol}${amountDueNow.toFixed(2)}\n`;
    }

    if (payOnDeliveryAmount > 0) {
      rowsHtml += `
                    <div class="payment-breakdown-row">
                        <span>Due on delivery:</span>
                        <span>${currencySymbol}${payOnDeliveryAmount.toFixed(2)}</span>
                    </div>`;
      rowsText += `Due on delivery: ${currencySymbol}${payOnDeliveryAmount.toFixed(2)}\n`;
    }

    paymentBreakdown = `
            <div class="payment-breakdown">
                <h4>Payment breakdown</h4>
                <div class="payment-breakdown-box">${rowsHtml}
                </div>
            </div>`;
    paymentBreakdownText = `\nPAYMENT BREAKDOWN\n=================\n${rowsText}`;
  }

  return {
    subtotal: subtotal.toFixed(2),
    shipping: shipping.toFixed(2),
    tax: tax.toFixed(2),
    total: total.toFixed(2),
    couponsSection,
    couponsSectionText,
    pricingExtraRows,
    pricingExtraRowsText,
    paymentBreakdown,
    paymentBreakdownText,
  };
};

export const sendOrderEmail = async ({ orderId, siteId, status, origin }: OrderEmailData): Promise<string> => {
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

  const companyName = site.companyName || site.meta?.businessName || 'Your Store';
  const currencySymbol = getStoreCountry(site).currencySymbol;

  const mainBranch = site.site?.branches?.find((b) => b.slug === 'main') || site.site?.branches?.[0];
  let contactEmail = mainBranch?.meta?.contact?.email;

  if (!contactEmail) {
    const createdById = (site as any).createdBy;

    if (createdById && typeof createdById === 'string') {
      const user = await db.collection('users').findOne({ _id: new ObjectId(createdById) });
      if (user && user.email) {
        contactEmail = user.email;
      }
    }
  }

  const businessAddress = mainBranch?.meta?.address
    ? `${mainBranch.meta.address.addressLine1 || ''}, ${mainBranch.meta.address.city || ''}, ${mainBranch.meta.address.state || ''} ${
        mainBranch.meta.address.pin || ''
      }`.replace(/\s+,/g, ',').trim()
    : '';

  const currentStatus = status || order.status;

  const formatDate = (date: Date | undefined | null) => formatDateIndia(date, 'Pending');

  const itemsWithTotals = (order.items || []).map((item: any) => ({
    ...item,
    total: (item?.price || 0) * (item?.quantity || 0),
  }));

  const itemsHtml = itemsWithTotals
    .map((item: any) => {
      const customization = item.extras?.customisation;
      const otherExtras = item.extras
        ? Object.entries(item.extras).filter(([key]) => key !== 'customisation' && key !== 'optionSlug')
        : [];

      return `
      <div class="order-item">
        <div class="item-info">
          <div class="item-name">${item.name}</div>
          <div class="item-details">Quantity: ${item.quantity} | Price: ${currencySymbol}${item.price}</div>
          ${
            customization
              ? `<div class="item-customization" style="margin-top: 8px; padding: 8px; background-color: #f5f5f5; border-radius: 4px; font-size: 13px; color: #666;">
            <strong>Customization:</strong> ${customization}
          </div>`
              : ''
          }
          ${
            otherExtras.length > 0
              ? `<div class="item-extras" style="margin-top: 4px; font-size: 12px; color: #888;">
            ${otherExtras.map(([key, value]) => `<div>${key}: ${String(value)}</div>`).join('')}
          </div>`
              : ''
          }
        </div>
        <div class="item-price">${currencySymbol}${Number(item.total || 0).toFixed(2)}</div>
      </div>
    `;
    })
    .join('');

  const isConfirmed = order.confirmedDate !== null && order.confirmedDate !== undefined;
  const isShipped = order.shippedDate !== null && order.shippedDate !== undefined;
  const isDelivered = order.deliveredDate !== null && order.deliveredDate !== undefined;

  const isConfirmedCurrent = currentStatus === 'confirmed' && !isConfirmed;
  const isShippedCurrent = currentStatus === 'shipped' && isConfirmed && !isShipped;
  const isDeliveredCurrent = currentStatus === 'delivered' && isShipped && !isDelivered;

  const getTimelineIcon = (isCompleted: boolean, isCurrent: boolean) => {
    if (isCompleted) {
      return `<table cellpadding="0" cellspacing="0" border="0" style="width: 24px; height: 24px; background-color: #28a745; border-radius: 50%; margin: 0 auto;"><tr><td style="text-align: center; vertical-align: middle; line-height: 1; font-size: 14px; color: white; font-weight: bold;">&#10003;</td></tr></table>`;
    }
    if (isCurrent) {
      return `<table cellpadding="0" cellspacing="0" border="0" style="width: 24px; height: 24px; background-color: #007bff; border-radius: 50%; margin: 0 auto;"><tr><td style="text-align: center; vertical-align: middle; line-height: 1; font-size: 10px; color: white; font-weight: bold;">&#9679;</td></tr></table>`;
    }
    return `<table cellpadding="0" cellspacing="0" border="0" style="width: 24px; height: 24px; background-color: #e9ecef; border: 2px solid #dee2e6; border-radius: 50%; margin: 0 auto;"><tr><td style="text-align: center; vertical-align: middle; line-height: 1; font-size: 14px; color: #6c757d; font-weight: bold;">&#9675;</td></tr></table>`;
  };

  const timelineHtml = `
      <table class="timeline-item" cellpadding="0" cellspacing="0" border="0" style="width: 100%; margin-bottom: 20px;">
        <tr>
          <td style="width: 30px; padding-top: 2px; vertical-align: top;">
            ${getTimelineIcon(true, false)}
          </td>
          <td class="timeline-content" style="padding-left: 12px; vertical-align: top; padding-top: 2px;">
            <div style="line-height: 1.5;">
              <strong style="display: block; margin-bottom: 4px;">Order Placed</strong>
              <small style="color: #6c757d; font-size: 13px;">${formatDate(order.orderDate)}</small>
            </div>
          </td>
        </tr>
      </table>
      <table class="timeline-item" cellpadding="0" cellspacing="0" border="0" style="width: 100%; margin-bottom: 20px;">
        <tr>
          <td style="width: 30px; padding-top: 2px; vertical-align: top;">
            ${getTimelineIcon(isConfirmed, isConfirmedCurrent)}
          </td>
          <td class="timeline-content" style="padding-left: 12px; vertical-align: top; padding-top: 2px;">
            <div style="line-height: 1.5;">
              <strong style="display: block; margin-bottom: 4px;">Order Confirmed</strong>
              <small style="color: #6c757d; font-size: 13px;">${formatDate(order.confirmedDate)}</small>
            </div>
          </td>
        </tr>
      </table>
      <table class="timeline-item" cellpadding="0" cellspacing="0" border="0" style="width: 100%; margin-bottom: 20px;">
        <tr>
          <td style="width: 30px; padding-top: 2px; vertical-align: top;">
            ${getTimelineIcon(isShipped, isShippedCurrent)}
          </td>
          <td class="timeline-content" style="padding-left: 12px; vertical-align: top; padding-top: 2px;">
            <div style="line-height: 1.5;">
              <strong style="display: block; margin-bottom: 4px;">Order Shipped</strong>
              <small style="color: #6c757d; font-size: 13px;">${formatDate(order.shippedDate)}</small>
            </div>
          </td>
        </tr>
      </table>
      <table class="timeline-item" cellpadding="0" cellspacing="0" border="0" style="width: 100%; margin-bottom: 20px;">
        <tr>
          <td style="width: 30px; padding-top: 2px; vertical-align: top;">
            ${getTimelineIcon(isDelivered, isDeliveredCurrent)}
          </td>
          <td class="timeline-content" style="padding-left: 12px; vertical-align: top; padding-top: 2px;">
            <div style="line-height: 1.5;">
              <strong style="display: block; margin-bottom: 4px;">Order Delivered</strong>
              <small style="color: #6c757d; font-size: 13px;">${formatDate(order.deliveredDate)}</small>
            </div>
          </td>
        </tr>
      </table>
    `;

  const itemsText = itemsWithTotals
    .map((item: any) => {
      const customization = item.extras?.customisation;
      const otherExtras = item.extras
        ? Object.entries(item.extras).filter(([key]) => key !== 'customisation' && key !== 'optionSlug')
        : [];

      let itemText = `- ${item.name}\n  Quantity: ${item.quantity}\n  Price: ${currencySymbol}${item.price}\n  Total: ${currencySymbol}${Number(item.total || 0).toFixed(2)}`;
      if (customization) itemText += `\n  Customization: ${customization}`;
      if (otherExtras.length > 0) itemText += '\n' + otherExtras.map(([key, value]) => `  ${key}: ${String(value)}`).join('\n');
      return itemText;
    })
    .join('\n\n');

  const timelineText = `✓ Order Placed - ${formatDate(order.orderDate)}
${isConfirmed ? '✓' : '○'} Order Confirmed - ${formatDate(order.confirmedDate)}
${isShipped ? '✓' : '○'} Order Shipped - ${formatDate(order.shippedDate)}
${isDelivered ? '✓' : '○'} Order Delivered - ${formatDate(order.deliveredDate)}`;

  const orderSummary = buildOrderSummaryEmailBlocks(order, currencySymbol);
  const deliverySecondaryPhone = order.deliveryAddress?.secondaryPhone;
  const trackingId = String(order.shippingSettings?.trackingId || '').trim();
  const courier = String(order.shippingSettings?.courier || '').trim();
  const trackingSection = trackingId
    ? `${courier ? `<p><strong>Courier:</strong> ${escapeHtml(courier)}</p>` : ''}<p><strong>Tracking ID:</strong> ${escapeHtml(trackingId)}</p>`
    : '';
  const trackingSectionText = trackingId
    ? `${courier ? `\nCourier: ${courier}` : ''}\nTracking ID: ${trackingId}`
    : '';

  const emailData = {
    orderNumber: order.orderNumber,
    orderDate: formatDate(order.orderDate),
    status: currentStatus,
    paymentMethod: order.paymentMethod?.name || order.paymentMethod?.type || '',
    paymentStatus: order.paymentStatus || '',

    customerName: order.customerInfo?.name || '',
    customerEmail: order.customerInfo?.email || '',
    customerPhone: order.customerInfo?.phone || '',

    deliveryName: order.deliveryAddress?.name || '',
    deliveryPhone: order.deliveryAddress?.phone || '',
    deliverySecondaryPhoneRow: deliverySecondaryPhone
      ? `<p><strong>Alternate Phone:</strong> ${escapeHtml(deliverySecondaryPhone)}</p>`
      : '',
    deliverySecondaryPhoneRowText: deliverySecondaryPhone ? `\nAlternate Phone: ${deliverySecondaryPhone}` : '',
    deliveryAddress: order.deliveryAddress?.address || '',
    deliveryCity: order.deliveryAddress?.city || '',
    deliveryState: order.deliveryAddress?.state || '',
    deliveryPinCode: order.deliveryAddress?.pinCode || '',
    trackingSection,
    trackingSectionText,

    currencySymbol,
    subtotal: orderSummary.subtotal,
    shipping: orderSummary.shipping,
    tax: orderSummary.tax,
    total: orderSummary.total,
    couponsSection: orderSummary.couponsSection,
    couponsSectionText: orderSummary.couponsSectionText,
    pricingExtraRows: orderSummary.pricingExtraRows,
    pricingExtraRowsText: orderSummary.pricingExtraRowsText,
    paymentBreakdown: orderSummary.paymentBreakdown,
    paymentBreakdownText: orderSummary.paymentBreakdownText,

    items: itemsHtml,
    timeline: timelineHtml,
    itemsText,
    timelineText,

    companyName,
    contactEmail,
    businessAddress,
    orderUrl: `${origin}/orders/${orderId}`,
  };

  let subject = '';
  switch (currentStatus) {
    case 'placed':
      subject = `${companyName} - Order ${order.orderNumber} - Order Placed`;
      break;
    case 'confirmed':
      subject = `${companyName} - Order ${order.orderNumber} - Confirmed`;
      break;
    case 'shipped':
      subject = `${companyName} - Order ${order.orderNumber} - Shipped`;
      break;
    case 'delivered':
      subject = `${companyName} - Order ${order.orderNumber} - Delivered`;
      break;
    case 'cancelled':
      subject = `${companyName} - Order ${order.orderNumber} - Cancelled`;
      break;
    default:
      subject = `${companyName} - Order ${order.orderNumber} - Status Update`;
  }

  // Validate customer email before sending
  const customerEmail = order.customerInfo?.email?.trim();
  if (!customerEmail || customerEmail === '') {
    throw new Error(`Cannot send order email: customer email is missing or empty for order ${order.orderNumber}`);
  }

  const messageId = await sendTemplatedEmail(
    siteId,
    'order-status',
    emailData as any,
    customerEmail,
    subject,
    `${companyName} <orders@xpress.site>`,
    contactEmail
  );

  logInfo('Order email sent', { orderId, messageId, status }, { siteId });
  return messageId;
};

export const sendOrderConfirmationEmail = async (orderId: string, siteId: string, origin: string): Promise<string> => {
  return sendOrderEmail({ orderId, siteId, status: 'placed', origin });
};

export type OrderCancellationEmailType = 'cancelled' | 'requested';

export interface OrderCancellationEmailOptions {
  orderId: string;
  siteId: string;
  origin: string;
  type: OrderCancellationEmailType;
  cancellationReason: string;
}

function buildCancellationCustomerCopy(type: OrderCancellationEmailType) {
  if (type === 'cancelled') {
    return {
      headline: 'Order cancelled',
      badgeLabel: 'Cancelled',
      badgeClass: 'badge-cancelled',
      noticeClass: 'notice-cancelled',
      introMessage:
        'This email confirms that your order has been cancelled. If payment was already collected, the store will process any applicable refund according to their policies.',
      subjectSuffix: 'Cancelled',
    };
  }

  return {
    headline: 'Cancellation request received',
    badgeLabel: 'Cancellation requested',
    badgeClass: 'badge-requested',
    noticeClass: 'notice-requested',
    introMessage:
      'We have received your request to cancel this order. The store will review it and update your order status. You will receive another email if the order is cancelled.',
    subjectSuffix: 'Cancellation request received',
  };
}

export const sendOrderCancellationCustomerEmail = async ({
  orderId,
  siteId,
  origin,
  type,
  cancellationReason,
}: OrderCancellationEmailOptions): Promise<string> => {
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

  const user = await db.collection('users').findOne({ _id: new ObjectId(site.createdBy) });
  if (!user) {
    throw new Error('User not found');
  }

  const companyName = site.companyName || site.meta?.businessName || 'Your Store';
  const currencySymbol = getStoreCountry(site).currencySymbol;
  const mainBranch = site.site?.branches?.find((b) => b.slug === 'main') || site.site?.branches?.[0];
  const contactEmail = user?.email;
  const businessAddress = mainBranch?.meta?.address
    ? `${mainBranch.meta.address.addressLine1 || ''}, ${mainBranch.meta.address.city || ''}, ${mainBranch.meta.address.state || ''} ${
        mainBranch.meta.address.pin || ''
      }`.replace(/\s+,/g, ',').trim()
    : '';

  const formatDate = (date: Date | undefined | null) => formatDateIndia(date, 'N/A');

  const copy = buildCancellationCustomerCopy(type);
  const customerEmail = order.customerInfo?.email?.trim();
  if (!customerEmail) {
    throw new Error(`Cannot send cancellation email: customer email is missing for order ${order.orderNumber}`);
  }

  const pricing = order.pricing as { subtotal?: number; shipping?: number; tax?: number; total?: number; totalWithTax?: number };
  const total =
    pricing?.totalWithTax ??
    pricing?.total ??
    (Number(pricing?.subtotal || 0) + Number(pricing?.shipping || 0) + Number(pricing?.tax || 0));

  const emailData = {
    companyName,
    contactEmail,
    businessAddress,
    orderNumber: order.orderNumber,
    orderDate: formatDate(order.orderDate),
    customerName: order.customerInfo?.name || 'Customer',
    paymentStatus: order.paymentStatus || '',
    currencySymbol,
    total: Number(total).toFixed(2),
    cancellationReason: cancellationReason || 'Not specified',
    orderUrl: `${origin.replace(/\/$/, '')}/orders/${orderId}`,
    headline: copy.headline,
    badgeLabel: copy.badgeLabel,
    badgeClass: copy.badgeClass,
    noticeClass: copy.noticeClass,
    introMessage: copy.introMessage,
  };

  const subject = `${companyName} - Order ${order.orderNumber} - ${copy.subjectSuffix}`;

  const messageId = await sendTemplatedEmail(
    siteId,
    'order-cancellation-customer',
    emailData as any,
    customerEmail,
    subject,
    `${companyName} <orders@xpress.site>`,
    contactEmail,
    true
  );

  logInfo('Cancellation customer email sent', { orderId, messageId }, { siteId });
  return messageId;
};


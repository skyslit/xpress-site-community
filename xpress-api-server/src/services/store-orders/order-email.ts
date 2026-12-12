import { getDb } from '../../db'
import { escapeHtml } from '../../lib/escape-html'
import { formatDateIndia } from '../../lib/format-date-india'
import { sendTemplatedEmail } from '../../lib/send-templated-email'
import { ObjectId } from 'mongodb';

interface OrderEmailData {
  orderId: string;
  siteId: string;
  origin: string;
  status?: string; // Optional status override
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
  confirmedDate?: Date;
  shippedDate?: Date;
  deliveredDate?: Date;
  shippingSettings?: {
    courier?: string;
    trackingId?: string;
  };
}

interface SiteDocument {
  _id: ObjectId;
  companyName: string;
  site: {
    branches: Array<{
      meta: {
        contact: {
          email: string;
        };
        address: {
          addressLine1: string;
          addressLine2: string;
          city: string;
          state: string;
          pin: string;
        };
      };
      slug: string;
    }>;
  };
  meta: {
    businessName: string;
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

/**
 * Send order status email to customer
 * @param orderId - MongoDB ObjectId of the order
 * @param siteId - MongoDB ObjectId of the site
 * @param status - Optional status override (if not provided, uses order's current status)
 */
export const sendOrderEmail = async ({ orderId, siteId, status, origin }: OrderEmailData): Promise<string> => {
  try {
    const db = getDb();
    // Fetch order details
    const order = await db.collection('orders').findOne({
      _id: new ObjectId(orderId),
      siteId
    }) as OrderDocument;

    if (!order) {
      throw new Error('Order not found');
    }

    // Fetch site details
    const site = await db.collection('sites').findOne({
      _id: new ObjectId(siteId)
    }) as SiteDocument;

    if (!site) {
      throw new Error('Site not found');
    }

    // Get main branch contact email
    const mainBranch = site.site.branches.find(branch => branch.slug === 'main');
    if (!mainBranch) {
      throw new Error('Main branch not found');
    }

    const contactEmail = mainBranch.meta.contact.email;
    const companyName = site.companyName || site.meta.businessName;
    const currencySymbol = site.meta.currencySymbol || '₹';
    const businessAddress = `${mainBranch.meta.address.addressLine1}, ${mainBranch.meta.address.city}, ${mainBranch.meta.address.state} ${mainBranch.meta.address.pin}`;

    // Use provided status or order's current status
    const currentStatus = status || order.status;
    
    const formatDate = (date: Date | undefined) => formatDateIndia(date, 'Pending')

    // Calculate item totals and format items HTML
    const itemsWithTotals = order.items.map(item => ({
      ...item,
      total: item.price * item.quantity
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

    // Determine timeline status
    const isConfirmed = order.confirmedDate !== null && order.confirmedDate !== undefined;
    const isShipped = order.shippedDate !== null && order.shippedDate !== undefined;
    const isDelivered = order.deliveredDate !== null && order.deliveredDate !== undefined;
    
    // Determine which status is current (not yet completed but is the current status)
    const isConfirmedCurrent = currentStatus === 'confirmed' && !isConfirmed;
    const isShippedCurrent = currentStatus === 'shipped' && isConfirmed && !isShipped;
    const isDeliveredCurrent = currentStatus === 'delivered' && isShipped && !isDelivered;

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

    // Format timeline as HTML using table layout for better email client compatibility
    const getTimelineIcon = (isCompleted: boolean, isCurrent: boolean, isPending: boolean) => {
      if (isCompleted) {
        return `<table cellpadding="0" cellspacing="0" border="0" style="width: 24px; height: 24px; background-color: #28a745; border-radius: 50%; margin: 0 auto;"><tr><td style="text-align: center; vertical-align: middle; line-height: 1; font-size: 14px; color: white; font-weight: bold;">&#10003;</td></tr></table>`;
      } else if (isCurrent) {
        return `<table cellpadding="0" cellspacing="0" border="0" style="width: 24px; height: 24px; background-color: #007bff; border-radius: 50%; margin: 0 auto;"><tr><td style="text-align: center; vertical-align: middle; line-height: 1; font-size: 10px; color: white; font-weight: bold;">&#9679;</td></tr></table>`;
      } else {
        return `<table cellpadding="0" cellspacing="0" border="0" style="width: 24px; height: 24px; background-color: #e9ecef; border: 2px solid #dee2e6; border-radius: 50%; margin: 0 auto;"><tr><td style="text-align: center; vertical-align: middle; line-height: 1; font-size: 14px; color: #6c757d; font-weight: bold;">&#9675;</td></tr></table>`;
      }
    };

    const timelineHtml = `
      <table class="timeline-item" cellpadding="0" cellspacing="0" border="0" style="width: 100%; margin-bottom: 20px;">
        <tr>
          <td style="width: 30px; padding-top: 2px; vertical-align: top;">
            ${getTimelineIcon(true, false, false)}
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
            ${getTimelineIcon(isConfirmed, isConfirmedCurrent, !isConfirmed && !isConfirmedCurrent)}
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
            ${getTimelineIcon(isShipped, isShippedCurrent, !isShipped && !isShippedCurrent)}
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
            ${getTimelineIcon(isDelivered, isDeliveredCurrent, !isDelivered && !isDeliveredCurrent)}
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

    // Format timeline as text
    const timelineText = `✓ Order Placed - ${formatDate(order.orderDate)}
${isConfirmed ? '✓' : '○'} Order Confirmed - ${formatDate(order.confirmedDate)}
${isShipped ? '✓' : '○'} Order Shipped - ${formatDate(order.shippedDate)}
${isDelivered ? '✓' : '○'} Order Delivered - ${formatDate(order.deliveredDate)}`;

    const orderSummary = buildOrderSummaryEmailBlocks(order, currencySymbol);
    const trackingId = String(order.shippingSettings?.trackingId || '').trim();
    const courier = String(order.shippingSettings?.courier || '').trim();
    const trackingSection = trackingId
      ? `${courier ? `<p><strong>Courier:</strong> ${escapeHtml(courier)}</p>` : ''}<p><strong>Tracking ID:</strong> ${escapeHtml(trackingId)}</p>`
      : '';
    const trackingSectionText = trackingId
      ? `${courier ? `\nCourier: ${courier}` : ''}\nTracking ID: ${trackingId}`
      : '';

    // Prepare email data
    const emailData = {
      // Order info
      orderNumber: order.orderNumber,
      orderDate: formatDate(order.orderDate),
      status: currentStatus,
      paymentMethod: order.paymentMethod.name,
      paymentStatus: order.paymentStatus,
      
      // Customer info
      customerName: order.customerInfo.name,
      customerEmail: order.customerInfo.email,
      customerPhone: order.customerInfo.phone,
      
      // Delivery info
      deliveryName: order.deliveryAddress.name,
      deliveryPhone: order.deliveryAddress.phone,
      deliveryAddress: order.deliveryAddress.address,
      deliveryCity: order.deliveryAddress.city,
      deliveryState: order.deliveryAddress.state,
      deliveryPinCode: order.deliveryAddress.pinCode,
      trackingSection,
      trackingSectionText,
      
      // Pricing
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
      
      // Formatted sections (HTML and text)
      items: itemsHtml,
      timeline: timelineHtml,
      itemsText: itemsText,
      timelineText: timelineText,
      
      // Company info
      companyName,
      contactEmail,
      businessAddress,
      orderUrl: `${origin}/orders/${orderId}`
    };

    // Determine subject based on status
    let subject = '';
    switch (currentStatus) {
      case 'placed':
        subject = `${companyName} - Order ${order.orderNumber} - Confirmation`;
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
      case 'refunded':
        subject = `${companyName} - Order ${order.orderNumber} - Refunded`;
        break;
      case 'partially_refunded':
        subject = `${companyName} - Order ${order.orderNumber} - Partially Refunded`;
        break;
      default:
        subject = `${companyName} - Order ${order.orderNumber} - Status Update`;
    }

    // Send email
    const messageId = await sendTemplatedEmail(
      'order-status',
      emailData as Record<string, string | number>,
      order.customerInfo.email,
      subject,
      `${companyName} <orders@xpress.site>`,
      [],
      true,
      siteId,
    );

    return messageId;

  } catch (error) {
    console.error('Error sending order email:', error);
    throw new Error(`Failed to send order email: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

/**
 * Send order email with custom status
 * @param orderId - MongoDB ObjectId of the order
 * @param siteId - MongoDB ObjectId of the site
 * @param status - Custom status to send
 */
export const sendOrderStatusEmail = async (orderId: string, siteId: string, status: string, origin: string): Promise<string> => {
  return sendOrderEmail({ orderId, siteId, status, origin });
};

export interface CancellationRejectionEmailOptions {
  orderId: string;
  siteId: string;
  origin: string;
  rejectionReason: string;
}

const formatOrderStatusLabel = (status: string): string => {
  switch (status) {
    case 'placed':
      return 'Unconfirmed';
    case 'confirmed':
      return 'Confirmed';
    case 'shipped':
      return 'Shipped';
    case 'delivered':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
    case 'refunded':
      return 'Refunded';
    default:
      return status;
  }
};

const formatPaymentStatusLabel = (status: string): string => {
  if (status === 'pending') return 'Unpaid';
  if (status === 'paid') return 'Paid';
  if (status === 'partially_refunded') return 'Partially refunded';
  if (status === 'refunded') return 'Refunded';
  if (status === 'failed') return 'Failed';
  return status;
};

export const sendCancellationRejectionEmail = async ({
  orderId,
  siteId,
  origin,
  rejectionReason,
}: CancellationRejectionEmailOptions): Promise<string> => {
  const db = getDb();

  const order = await db.collection('orders').findOne({
    _id: new ObjectId(orderId),
    siteId,
  }) as OrderDocument | null;

  if (!order) {
    throw new Error('Order not found');
  }

  const site = await db.collection('sites').findOne({
    _id: new ObjectId(siteId),
  }) as SiteDocument | null;

  if (!site) {
    throw new Error('Site not found');
  }

  const mainBranch = site.site.branches.find((branch) => branch.slug === 'main') || site.site.branches[0];
  if (!mainBranch) {
    throw new Error('Main branch not found');
  }

  const user = await db.collection('users').findOne({ _id: new ObjectId(site.createdBy) });
  if (!user) {
    throw new Error('User not found');
  }

  const contactEmail = user?.email;
  const merchantEmail = contactEmail?.trim() || '';
  const companyName = site.companyName || site.meta.businessName;
  const currencySymbol = site.meta.currencySymbol || '₹';
  const customerEmail = order.customerInfo?.email?.trim();

  if (!customerEmail) {
    throw new Error(`Cannot send rejection email: customer email is missing for order ${order.orderNumber}`);
  }

  const formatDate = (date: Date | undefined | null) => formatDateIndia(date, 'N/A')

  const pricing = order.pricing as { total?: number; totalWithTax?: number; subtotal?: number };
  const total =
    pricing?.totalWithTax ??
    pricing?.total ??
    Number(pricing?.subtotal || 0);

  const normalizedOrigin = origin.replace(/\/$/, '');
  const emailData = {
    companyName,
    contactEmail,
    customerName: order.customerInfo?.name || 'Customer',
    orderNumber: order.orderNumber,
    orderDate: formatDate(order.orderDate),
    orderStatus: formatOrderStatusLabel(order.status),
    paymentStatus: formatPaymentStatusLabel(order.paymentStatus),
    currencySymbol,
    total: Number(total).toFixed(2),
    rejectionReason: rejectionReason.trim() || 'Not specified',
    introMessage:
      `Thank you for reaching out about order #${order.orderNumber}. After reviewing your cancellation request, we're unable to approve it at this time for the following reason:`,
    closingMessage:
      `Your order will continue as planned, and we'll share further updates with you as soon as they're available. We truly appreciate your understanding and your business.`,
    orderUrl: `${normalizedOrigin}/orders/${orderId}`,
  };

  const subject = `${companyName} - Order ${order.orderNumber} - Cancellation request update`;

  const messageId = await sendTemplatedEmail(
    'order-cancellation-rejected',
    emailData as Record<string, string | number>,
    customerEmail,
    subject,
    `${companyName} <orders@xpress.site>`,
    merchantEmail ? [merchantEmail] : [],
    true,
    siteId,
  );

  return messageId;
};

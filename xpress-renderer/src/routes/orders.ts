import { Request, Response } from 'express';
import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getSiteFromHost } from '../repo';
import { getRequestSource } from '../utils/get-request-source';
import { sendOrderConfirmationEmail, sendOrderCancellationCustomerEmail } from '../lib/order-email';
import { sendNewOrderNotificationToSiteOwner, sendCancellationNotificationToSiteOwner } from '../lib/site-owner-email';
import { notifyOrderWhatsApp } from '../lib/order-whatsapp';
import * as storeSettingsRepository from '../repositories/store-settings-repository';
import { getNextOrderNumber } from '../utils/sequence';
import { Cart } from '../core/cart-v2';
import { xpressSecurity, xpressLogs } from '@skyslit/xpress-defense';
import { canDigitalAccess, getOrderDigitalAsset } from '../lib/order-digital-assets';
import { logCaught, logInfo } from '../lib/story-log';
import { recordAppliedOfferOrders } from '../lib/offer-orders';
import { findCatalogGateway, rewritePluginUrlToSiteProxy, startGatewayPayment } from '../lib/payment-gateway';
import { getStoreCountry } from '../lib/store-currency';
import { releaseOrderComboUnits } from '../core/cart-v2/functions/combo-quantity';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Strip non-digits and leading Indian country code (91) for comparison. */
function normalizePhone(phoneNum: string): string {
    let cleaned = String(phoneNum || '').replace(/\D/g, '');
    cleaned = cleaned.replace(/^91/, '');
    return cleaned;
}

function isValidPhoneFormat(phone: string): boolean {
    return /^\d{10}$/.test(normalizePhone(phone));
}

// GET - Track order by orderId and email or phone number
export async function trackOrder(req: Request, res: Response) {
    try {
        const siteId = req.query.siteId as string;
        const orderId = req.query.orderId as string;
        const email = (req.query.email as string | undefined)?.trim();
        const phone = (req.query.phone as string | undefined)?.trim();

        if (!siteId || !orderId) {
            return res.status(400).json({
                error: 'Site ID and Order ID are required'
            });
        }

        if (!email && !phone) {
            return res.status(400).json({
                error: 'Either email or phone number is required'
            });
        }

        if (email && !EMAIL_REGEX.test(email)) {
            return res.status(400).json({
                error: 'Invalid email format'
            });
        }

        if (!email && phone && !isValidPhoneFormat(phone)) {
            return res.status(400).json({
                error: 'Please enter a valid 10-digit phone number'
            });
        }

        const db = getDb();
        const ordersCollection = db.collection('orders');

        let query: any = { siteId: siteId };

        if (ObjectId.isValid(orderId)) {
            query._id = new ObjectId(orderId);
        } else {
            query.orderNumber = orderId.trim();
        }

        const order = await ordersCollection.findOne(query);

        if (!order) {
            return res.status(404).json({
                error: 'Order not found'
            });
        }

        if (email) {
            const orderEmail = order.customerInfo?.email?.toLowerCase().trim();
            if (orderEmail !== email.toLowerCase()) {
                return res.status(403).json({
                    error: 'Email address does not match this order'
                });
            }
        } else if (normalizePhone(order.customerInfo?.phone || '') !== normalizePhone(phone || '')) {
            return res.status(403).json({
                error: 'Phone number does not match this order'
            });
        }

        return res.json({
            order
        });

    } catch (error) {
        logCaught('Track order failed', error, { orderId: req.query.orderId }, { siteId: typeof req.query.siteId === 'string' ? req.query.siteId : null });
        return res.status(500).json({
            error: 'Failed to track order'
        });
    }
}

async function getSiteIdFromRequest(req: Request): Promise<string | null> {
    const { host } = getRequestSource(req);
    if (!host) return null;
    const site = await getSiteFromHost(host);
    const siteId = site ? site._id.toString() : null;
    if (siteId) xpressLogs.setContext({ siteId });
    return siteId;
}

export const trackProductOrderAnalytics = async (
    sessionId: string,
    siteId: string,
    items: any[]
) => {
    const db = getDb();
    if (sessionId) {
        const session: any = await db.collection('user_sessions').findOne({ _id: ObjectId.createFromHexString(sessionId) });
        if (session) {
            for (const item of items) {
                const productId = String(item.productId);
                try {
                    const productOrderAnalytics = db.collection('analytics_product_orders');
                    const op = await productOrderAnalytics.updateOne({
                        productId,
                        siteId,
                        sessionId
                    }, {
                        $set: {
                            instagramUserName: session?.identity?.instagramUserName || null,
                            identified: session?.identity?.instagramUserName ? true : false
                        },
                        $setOnInsert: {
                            createdAt: new Date()
                        }
                    }, { upsert: true });

                    if (op.upsertedCount === 1) {
                        await db.collection('products').updateOne({
                            _id: ObjectId.createFromHexString(productId),
                            siteId
                        }, {
                            $inc: {
                                totalPurchases: 1
                            }
                        });
                    }
                } catch (e) {
                    logCaught('Order analytics failed', e, { productId, sessionId }, { siteId });
                }
            }
        }
    }
}

// POST - Create a new order
export async function createOrder(req: Request, res: Response) {
    let siteId: string | null = null;
    try {
        siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        const {
            sessionId,
            trackerId,
            cartId,
            origin,
            directPaymentTransactionId,
            totalWithTaxAsDisplayedInUI,
            customerNote,
        } = req.body;

        if (!cartId || !origin) {
            return res.status(400).json({
                error: 'Missing required fields: cartId, origin'
            });
        }

        const db = getDb();

        const cart = new Cart();
        await cart.loadCart(cartId, true);
        await cart.loadFull();

        cart.data.trackerId = trackerId;
        cart.data.sessionId = sessionId;

        if (cart.data.hasQtyMismatch === true) {
            return res.status(400).json({ error: 'qty_mismatch_checkout' });
        }

        if (cart.data.isSecondaryPhoneRequired && !cart.data.customerAddress?.secondaryPhone) {
            return res.status(400).json({
                error: 'secondary_phone_required',
                message: 'Secondary phone number is required',
            });
        }

        if (typeof totalWithTaxAsDisplayedInUI === 'number') {
            if (totalWithTaxAsDisplayedInUI !== cart.data.totalWithTax) {
                return res.status(400).json({ error: 'price_mismatch_checkout' });
            }
        }

        let orderNumber = `temp-0001`;

        const selectedMethodId = cart.data.selectedPaymentMethodId;
        const candidateGatewayId = selectedMethodId === 'cod'
            ? cart.data.selectedPrepaymentMethodId
            : selectedMethodId;
        const paymentGateway = candidateGatewayId && candidateGatewayId !== 'upi'
            ? await findCatalogGateway(candidateGatewayId)
            : null;
        const collectPaymentNow = Boolean(paymentGateway) && Number(cart.data.amountDueNow) >= 1;

        const orderDate = new Date();

        const orderStatus = collectPaymentNow === false ? 'placed' : 'pending';

        if (collectPaymentNow === false) {
            orderNumber = (await getNextOrderNumber(siteId, orderDate)).orderNumber;
        }

        // Create order document
        cart.data.origin = origin;

        logInfo('Creating order', { cartId }, { siteId });
        const order = await cart.createOrder(
            orderNumber,
            orderStatus,
            directPaymentTransactionId,
            typeof customerNote === 'string' ? customerNote.trim() : ''
        );

        xpressLogs.log({
            siteId,
            message: 'Order created',
            data: {
                orderId: order._id.toString(),
                orderNumber,
                orderStatus,
            },
        });

        // Send customer confirmation email and site owner notification for orders that are already "placed" (COD/UPI).
        // Do not fail order creation if email sending fails.

        try {
            if (trackerId) {
                const allProductIds = cart.data.items.map((item) => item.productId);
                const tracker = await db.collection('instagram-post-trackers').findOne({ _id: ObjectId.createFromHexString(trackerId), siteId });
                if (tracker) {
                    const hasProduct = tracker.productIdsToLink.some((productId) => allProductIds.includes(productId));
                    if (hasProduct) {
                        await db.collection('orders').updateOne({ _id: order._id }, { $set: { trackerId, sessionId, shouldTrack: true, tracked: false } });
                    }
                }
            }
        } catch (e) {
            logCaught('Order tracker failed', e, { orderId: order._id.toString(), cartId }, { siteId });
        }

        if (orderStatus === 'placed') {
            if (trackerId) {
                await db.collection('orders').updateOne({ _id: order._id }, { $set: { tracked: true } });
                await db.collection('instagram-post-trackers').updateOne({ _id: ObjectId.createFromHexString(trackerId) }, { 
                    $inc: { totalOrdersPlaced: 1, totalOrderValue: cart.data.totalWithTax } 
                });
            }

            try {
                await trackProductOrderAnalytics(sessionId, siteId, cart.data.items);
            } catch (e) {
                logCaught('Order analytics failed', e, { orderId: order._id.toString(), cartId }, { siteId });
            }

            for (const coupon of cart?.data?.coupons ?? []) {
                try {
                    await db.collection('store-coupons').updateOne(
                        { _id: ObjectId.createFromHexString(String(coupon._id)), siteId },
                        { $inc: { usesCount: 1 } }
                    );
                } catch (incErr) {
                    logCaught('Coupon use count failed', incErr, {
                        orderId: order._id.toString(),
                        couponId: coupon?._id ? String(coupon._id) : undefined,
                    }, { siteId });
                }
            }

            await recordAppliedOfferOrders(siteId, cart.data.offersApplied, order._id.toString());

            const orderIdStr = order._id.toString();
            // Send customer confirmation email
            Promise.resolve()
                .then(() => sendOrderConfirmationEmail(orderIdStr, siteId, origin))
                .catch((err) => logCaught('Order confirmation email failed', err, { orderId: orderIdStr }, { siteId }));
            
            // Send site owner notification email
            Promise.resolve()
                .then(() => sendNewOrderNotificationToSiteOwner(orderIdStr, siteId, origin))
                .catch((err) => logCaught('Site owner order email failed', err, { orderId: orderIdStr }, { siteId }));

            void notifyOrderWhatsApp({ siteId, orderId: orderIdStr, event: 'placed' })
        }

        // Reduce stock when the order is placed now. A catalog gateway reduces stock after payment.
        if (!collectPaymentNow) {
            await cart.reduceStock();
        }

        // Clear cart for COD and UPI orders
        if (!collectPaymentNow) {
            await cart.clearCart();
        }

        // Determine next URL based on payment method
        let nextUrl = `/orders/${order._id.toString()}?order_placed=true`;

        if (collectPaymentNow === true && paymentGateway) {
            const orderId = order._id.toString();
            const site = await db.collection('sites').findOne({ _id: new ObjectId(siteId) });
            if (!site) {
                return res.status(404).json({ error: 'Site not found' });
            }
            const amount = Number(order.pricing?.amountDueNow);
            if (!Number.isFinite(amount) || amount < 1) {
                return res.status(400).json({ error: 'Payment amount is too small' });
            }
            const { currencyIso } = getStoreCountry(site);
            let cancelPath = '/checkout';
            if (order.cartType === 'temporary') {
                const temporaryCartId = order.cartId ? String(order.cartId) : '';
                cancelPath = temporaryCartId
                    ? `/checkout?cartId=${encodeURIComponent(temporaryCartId)}`
                    : '/checkout';
            }
            const customerInfo = order.customerInfo || {};
            const storeName = String(site.title || site.companyName || site.meta?.businessName || 'Your Store')
                .replace(/\s+/g, ' ')
                .trim() || 'Your Store';
            const themeColor = site.site?.meta?.primaryColor || '#000000';
            const storeOrigin = requestOrigin(req);
            logInfo('Starting payment', { orderId, gatewayId: paymentGateway.id }, { siteId });
            let started: { reference: string; url: string };
            try {
                started = await startGatewayPayment(paymentGateway, siteId, {
                    orderId,
                    amount,
                    currency: currencyIso,
                    customer: {
                        name: String(customerInfo.name || ''),
                        email: String(customerInfo.email || ''),
                        phone: String(customerInfo.phone || ''),
                    },
                    storeName,
                    themeColor,
                    successUrl: `${storeOrigin}/orders/${orderId}?payment=success`,
                    cancelUrl: `${storeOrigin}${cancelPath}`,
                });
            } catch (error) {
                logCaught('Start payment failed', error, { orderId, gatewayId: paymentGateway.id }, { siteId });
                return res.status(500).json({ error: 'Failed to process payment' });
            }
            const saved = await db.collection('orders').updateOne(
                {
                    _id: order._id,
                    $or: [
                        { 'paymentMethodPayload.orderId': { $exists: false } },
                        { 'paymentMethodPayload.orderId': null },
                    ],
                },
                {
                    $set: {
                        paymentMethodPayload: {
                            vendor: paymentGateway.id,
                            orderId: started.reference,
                        },
                    },
                },
            );
            if (saved.matchedCount === 0) {
                return res.status(409).json({ error: 'Payment already started for this order' });
            }
            nextUrl = rewritePluginUrlToSiteProxy(paymentGateway, started.url, storeOrigin);
            logInfo('Payment started', { orderId, gatewayId: paymentGateway.id }, { siteId });
        }

        return res.json({
            orderId: order._id.toString(),
            orderNumber: orderNumber,
            nextUrl: nextUrl,
            order: {
                _id: order._id.toString(),
                ...order
            }
        });

    } catch (error) {
        logCaught('Create order failed', error, { cartId: req.body?.cartId }, { siteId });
        return res.status(500).json({ error: 'Failed to create order' });
    }
}

// GET - Get order by ID
export async function getOrder(req: Request, res: Response) {
    try {
        const siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        const orderId = req.params.orderId;
        if (!orderId) {
            return res.status(400).json({ error: 'Order ID is required' });
        }

        if (!ObjectId.isValid(orderId as string)) {
            return res.status(400).json({ error: 'Invalid Order ID format' });
        }

        const db = getDb();
        const ordersCollection = db.collection('orders');

        const order = await ordersCollection.findOne({
            _id: new ObjectId(orderId as string),
            siteId
        });

        if (!order) {
            return res.status(404).json({ error: 'Order not found' });
        }

        return res.json({ order });

    } catch (error) {
        logCaught('Fetch order failed', error, { orderId: req.params.orderId });
        return res.status(500).json({ error: 'Failed to fetch order' });
    }
}

// GET - Digital download links for a line item (only after payment is complete)
export async function getOrderDigitalDownloads(req: Request, res: Response) {
    try {
        const siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        const orderId = req.params.orderId;
        const productId = typeof req.query.productId === 'string' ? req.query.productId.trim() : '';
        if (!orderId || !ObjectId.isValid(orderId as string) || !productId) {
            return res.status(400).json({ error: 'Order ID and productId are required' });
        }

        const db = getDb();
        const order = await db.collection('orders').findOne({
            _id: new ObjectId(orderId as string),
            siteId,
        });

        if (!order) {
            return res.status(404).json({ error: 'Order not found' });
        }

        const status = order.status;
        if (!canDigitalAccess(order)) {
            const unavailable = status === 'cancelled' || status === 'refunded';
            return res.json({
                accessible: false,
                status,
                links: [],
                message: unavailable
                    ? 'Downloads are not available for this order.'
                    : 'Downloads will be available after payment is complete.',
            });
        }

        const item = order.items.find(
            (line: any) => line.isDigital === true && line.productId === productId
        );

        if (!item) {
            return res.status(404).json({ error: 'Digital item not found on this order' });
        }

        const asset = await getOrderDigitalAsset({
            siteId,
            orderId: String(orderId),
            productId,
        });
        const links = asset?.links ?? [];

        return res.json({
            accessible: true,
            status,
            message: links.length
                ? ''
                : 'Downloads are not ready yet. Please contact the store.',
            links,
        });
    } catch (error) {
        logCaught('Fetch digital downloads failed', error, {
            orderId: req.params.orderId,
            productId: req.query.productId,
        });
        return res.status(500).json({ error: 'Failed to fetch digital downloads' });
    }
}

function buildCancellationReasonText(
    reasonLabel: string,
    otherDetails?: string
): string {
    const label = String(reasonLabel || '').trim();
    const details = String(otherDetails || '').trim();
    if (!details) return label;
    return `${label}: ${details}`;
}

function requestOrigin(req: Request): string {
    const forwarded = req.get('x-forwarded-proto');
    const proto = (forwarded ? forwarded.split(',')[0] : req.protocol || 'http').trim();
    const host = req.get('host') || 'localhost';
    return `${proto}://${host}`;
}

function resolveOrderOrigin(order: Record<string, unknown>, req: Request): string {
    const fromOrder = String(order?.origin || '').replace(/\/$/, '');
    if (fromOrder) return fromOrder;

    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const host = req.get('x-forwarded-host') || req.get('host') || '';
    if (host) return `${proto}://${host}`.replace(/\/$/, '');

    return '';
}

function dispatchCancellationEmails(
    orderIdStr: string,
    siteIdStr: string,
    origin: string,
    emailType: 'cancelled' | 'requested',
    cancellationReason: string,
    notifyCustomer: boolean
): void {
    if (!origin) {
        console.warn('[cancelOrder] Skipping cancellation emails: origin URL not available', {
            orderId: orderIdStr,
            siteId: siteIdStr,
        });
        return;
    }

    if (emailType === 'requested' && notifyCustomer) {
        void sendOrderCancellationCustomerEmail({
            orderId: orderIdStr,
            siteId: siteIdStr,
            origin,
            type: emailType,
            cancellationReason,
        })
            .catch((err) => logCaught('Cancellation customer email failed', err, { orderId: orderIdStr }, { siteId: siteIdStr }));
    }

    void sendCancellationNotificationToSiteOwner({
        orderId: orderIdStr,
        siteId: siteIdStr,
        origin,
        type: emailType,
        cancellationReason,
    })
        .catch((err) => logCaught('Cancellation merchant email failed', err, { orderId: orderIdStr }, { siteId: siteIdStr }));

    void notifyOrderWhatsApp({
        siteId: siteIdStr,
        orderId: orderIdStr,
        event: emailType === 'requested' ? 'cancel_requested' : 'cancelled',
    })
}

// POST - Cancel order or request cancellation (storefront)
export async function cancelOrder(req: Request, res: Response) {
    try {
        const {
            siteId,
            orderId,
            email,
            phone,
            reasonId,
            reasonLabel,
            otherDetails,
        } = req.body || {};

        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
        const providedPhone = typeof phone === 'string' ? phone.trim() : '';

        if (!siteId || !orderId || (!normalizedEmail && !providedPhone)) {
            return res.status(400).json({
                success: false,
                message: 'Site ID, order ID, and email or phone are required.',
            });
        }

        if (!reasonLabel || !String(reasonLabel).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Please select a reason for cancellation.',
            });
        }

        if (normalizedEmail && !EMAIL_REGEX.test(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email address.',
            });
        }

        if (!normalizedEmail && !isValidPhoneFormat(providedPhone)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid 10-digit phone number.',
            });
        }

        const storeSettings = await storeSettingsRepository.findOne(String(siteId));
        const tradePolicies = storeSettings?.tradePolicies || {};
        const allowOrderCancellation = tradePolicies.allowOrderCancellation === true;
        const requireMerchantApprovalForUnconfirmed =
            tradePolicies.requireMerchantApprovalForUnconfirmed === true;

        if (!allowOrderCancellation) {
            return res.status(403).json({
                success: false,
                message: 'Order cancellation is not available for this store.',
            });
        }

        const db = getDb();
        const ordersCollection = db.collection('orders');

        let orderQuery: any = { siteId: String(siteId) };
        if (ObjectId.isValid(orderId)) {
            orderQuery._id = new ObjectId(orderId);
        } else {
            orderQuery.orderNumber = String(orderId).trim();
        }

        const order = await ordersCollection.findOne(orderQuery);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'We could not find this order. Please check your order ID and try again.',
            });
        }

        if (normalizedEmail) {
            if (order.customerInfo?.email?.toLowerCase().trim() !== normalizedEmail) {
                return res.status(403).json({
                    success: false,
                    message: 'The email address does not match this order.',
                });
            }
        } else if (normalizePhone(order.customerInfo?.phone || '') !== normalizePhone(providedPhone)) {
            return res.status(403).json({
                success: false,
                message: 'The phone number does not match this order.',
            });
        }

        const status = String(order.status || 'placed');

        if (status === 'delivered') {
            return res.status(400).json({
                success: false,
                message: 'This order has already been delivered and can no longer be cancelled.',
            });
        }

        if (status === 'cancelled') {
            return res.status(400).json({
                success: false,
                message: 'This order has already been cancelled.',
            });
        }

        if (status === 'refunded') {
            return res.status(400).json({
                success: false,
                message: 'This order has been refunded and can no longer be cancelled.',
            });
        }

        if (order.requestedCancellation === true) {
            return res.status(400).json({
                success: false,
                message:
                    'A cancellation request is already pending for this order. The store will review it shortly.',
            });
        }

        const now = new Date();
        const cancellationReason = buildCancellationReasonText(
            String(reasonLabel),
            otherDetails ? String(otherDetails) : undefined
        );
        const cancellationReasonId = reasonId ? String(reasonId) : undefined;

        const isUnconfirmed = status === 'placed';
        const autoCancel =
            isUnconfirmed && !requireMerchantApprovalForUnconfirmed;

        const orderIdStr = order._id.toString();
        const siteIdStr = String(siteId);
        const origin = resolveOrderOrigin(order, req);
        const notifyCustomer = !!order.customerInfo?.email?.trim();

        logInfo('Cancelling order', { orderId: orderIdStr, siteId: siteIdStr }, { siteId: siteIdStr });
        if (autoCancel) {
            const cancelRes = await fetch(`${process.env.XPRESS_APP_BASE_URL || 'http://xpress-app'}/api/site/store/orders/update-status`, {
                headers: {
                    'Content-Type': 'application/json',
                    'x-internal-secret-key': xpressSecurity.acl.getInternalSecretKey(),
                },
                method: 'PUT',
                body: JSON.stringify({
                    siteId: siteIdStr,
                    orderId,
                    status: 'cancelled',
                })
            });
            
            if (!cancelRes.ok) {
                logCaught('Cancel order failed', new Error('Failed to cancel order'), {
                    orderId,
                    status: cancelRes.status,
                }, { siteId: siteIdStr });
                throw new Error('Failed to cancel order');
            }

            await ordersCollection.updateOne(
                { _id: order._id },
                {
                    $set: {
                        cancellationReason,
                        cancellationReasonId,
                        cancelledAt: now,
                        updatedAt: now,
                    },
                }
            );

            dispatchCancellationEmails(orderIdStr, siteIdStr, origin, 'cancelled', cancellationReason, notifyCustomer);
            try {
                await releaseOrderComboUnits(order);
            } catch (releaseError) {
                logCaught('Combo unit release failed', releaseError, { orderId: orderIdStr }, { siteId: siteIdStr });
            }

            logInfo('Order cancelled', { orderId: orderIdStr, siteId: siteIdStr }, { siteId: siteIdStr });
            return res.json({
                success: true,
                cancelled: true,
                cancellationRequested: false,
                message: notifyCustomer
                    ? 'Your order has been cancelled successfully. You will receive a confirmation shortly.'
                    : 'Your order has been cancelled successfully.',
            });
        }

        await ordersCollection.updateOne(
            { _id: order._id },
            {
                $set: {
                    requestedCancellation: true,
                    cancellationReason,
                    cancellationReasonId,
                    cancellationRequestedAt: now,
                    updatedAt: now,
                },
            }
        );

        dispatchCancellationEmails(orderIdStr, siteIdStr, origin, 'requested', cancellationReason, notifyCustomer);

        logInfo('Cancellation requested', { orderId: orderIdStr, siteId: siteIdStr }, { siteId: siteIdStr });
        return res.json({
            success: true,
            cancelled: false,
            cancellationRequested: true,
            message:
                'Your cancellation request has been submitted. The store will review it and update your order status.',
        });
    } catch (error) {
        logCaught('Cancel order failed', error, {
            orderId: req.body?.orderId,
            siteId: req.body?.siteId,
        }, { siteId: typeof req.body?.siteId === 'string' ? req.body.siteId : null });
        return res.status(500).json({
            success: false,
            message: 'Something went wrong while processing your cancellation. Please try again.',
        });
    }
}

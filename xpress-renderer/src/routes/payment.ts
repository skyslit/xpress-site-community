import { Request, Response } from 'express';
import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { sendOrderConfirmationEmail } from '../lib/order-email';
import { sendNewOrderNotificationToSiteOwner } from '../lib/site-owner-email';
import { sendDigitalDownloadEmail } from '../lib/order-digital-assets';
import { notifyOrderWhatsApp } from '../lib/order-whatsapp';
import { getNextOrderNumber } from '../utils/sequence';
import { Cart } from '../core/cart-v2';
import { trackProductOrderAnalytics } from './orders';
import { xpressLogs } from '@skyslit/xpress-defense';
import { logCaught, logInfo } from '../lib/story-log';
import { recordAppliedOfferOrders } from '../lib/offer-orders';
import { findCatalogGateway, reconcileGatewayPayment } from '../lib/payment-gateway';

export async function processGatewayPayment(reference: string, source: 'callback' | 'poll') {
    const db = getDb();
    const ordersCollection = db.collection('orders');

    const order = await ordersCollection.findOne({
        'paymentMethodPayload.orderId': reference,
        status: 'pending',
        processed: {
            $ne: true
        }
    });

    if (!order) {
        throw new Error('Order not found or already processed');
    }

    const vendor = typeof order.paymentMethodPayload?.vendor === 'string' ? order.paymentMethodPayload.vendor : '';
    const gateway = await findCatalogGateway(vendor);
    if (!gateway) {
        throw new Error('Payment gateway is not configured');
    }

    if (order.siteId) {
        xpressLogs.setContext({ siteId: String(order.siteId) });
    }
    logInfo('Processing payment', { orderId: String(order._id), source, vendor }, { siteId: order.siteId ? String(order.siteId) : null });

    const result = await reconcileGatewayPayment(gateway, String(order.siteId), reference, source);
    if (result.state === 'pending') {
        return { state: 'pending' as const, orderId: order._id.toString() };
    }

    if (result.state === 'failed') {
        await ordersCollection.updateOne(
            { _id: order._id },
            {
                $set: {
                    processed: true,
                    updatedAt: new Date(),
                    __internal_paymentStatus: result.paymentStatus || 'failed',
                }
            }
        );
        return { state: 'failed' as const, orderId: order._id.toString() };
    }

    const cart = new Cart();
    await cart.loadCart(order.cartId, true);

    const isCaptured = result.captured === true;
    let orderNumber = order.orderNumber;

    if (!orderNumber || String(orderNumber).startsWith('temp-')) {
        orderNumber = (await getNextOrderNumber(order.siteId, order.orderDate)).orderNumber;
    }

    const updatePayload: any = {
        status: 'placed',
        confirmedDate: null,
        updatedAt: new Date(),
        processSource: source,
        orderNumber
    };
    if (isCaptured) {
        const fullyPaid = order?.pricing?.payOnDeliveryAmount === 0;
        updatePayload.paymentStatus = fullyPaid === true ? 'paid' : 'partially_paid';
        updatePayload.paymentDetails = {
            paymentId: result.paymentId,
            gatewayOrderId: reference,
            amount: result.amount,
            currency: result.currency,
            method: result.method,
            capturedAt: result.paidAt ? new Date(result.paidAt) : new Date(),
        };
    }

    await ordersCollection.updateOne(
        { _id: order._id },
        { $set: updatePayload }
    );

    xpressLogs.log({
        siteId: String(order.siteId),
        message: 'Payment captured',
        data: {
            orderId: order._id.toString(),
            orderNumber,
            orderStatus: 'placed',
            paymentStatus: isCaptured ? 'paid' : 'authorized',
            processSource: source,
        },
    });

    try {
        if (order?.shouldTrack === true && order?.tracked === false) {
            if (order?.trackerId) {
                await db.collection('orders').updateOne({ _id: ObjectId.createFromHexString(String(order._id)) }, { $set: { tracked: true } });
                await db.collection('instagram-post-trackers').updateOne({ _id: ObjectId.createFromHexString(order?.trackerId) }, { 
                    $inc: { totalOrdersPlaced: 1, totalOrderValue: cart.data.totalWithTax } 
                });
            }
        }
    } catch (e) {
        logCaught('Payment tracker failed', e, { orderId: order._id.toString() }, { siteId: String(order.siteId) });
    }

    try {
        await trackProductOrderAnalytics(order.sessionId, order.siteId, order.items);
    } catch (e) {
        logCaught('Payment analytics failed', e, { orderId: order._id.toString() }, { siteId: String(order.siteId) });
    }

    for (const coupon of order?.coupons ?? []) {
        try {
            await db.collection('store-coupons').updateOne(
                { _id: ObjectId.createFromHexString(String(coupon._id)), siteId: String(order.siteId) },
                { $inc: { usesCount: 1 } }
            );
        } catch (incErr) {
            logCaught('Coupon use count failed', incErr, {
                orderId: order._id.toString(),
                couponId: coupon?._id ? String(coupon._id) : undefined,
            }, { siteId: String(order.siteId) });
        }
    }

    await recordAppliedOfferOrders(String(order.siteId), order.offersApplied, order._id.toString());

    await cart.reduceStock();

    // Send customer confirmation email and site owner notification now that payment is successful and order is placed.
    // Do not fail processing if email sending fails.
    const orderIdStr = order._id.toString();
    const origin = (order as any)?.origin || '';
    if (origin) {
        // Send customer confirmation email
        Promise.resolve()
            .then(() => sendOrderConfirmationEmail(orderIdStr, order.siteId, origin))
            .catch((err) => logCaught('Order confirmation email failed', err, { orderId: orderIdStr }, { siteId: String(order.siteId) }));

        // Send site owner notification email
        Promise.resolve()
            .then(() => sendNewOrderNotificationToSiteOwner(orderIdStr, order.siteId, origin))
            .catch((err) => logCaught('Site owner order email failed', err, { orderId: orderIdStr }, { siteId: String(order.siteId) }));
    } else {
        console.warn('Skipping order emails: missing origin on order', { orderId: orderIdStr });
    }

    void notifyOrderWhatsApp({
        siteId: String(order.siteId),
        orderId: orderIdStr,
        event: 'placed',
    })

    if (updatePayload.paymentStatus === 'paid') {
        try {
            const messageId = await sendDigitalDownloadEmail({ siteId: order.siteId, orderId: orderIdStr });
            if (messageId) {
                logInfo('Digital download email sent', { orderId: orderIdStr, messageId }, { siteId: String(order.siteId) });
            }
        } catch (err) {
            logCaught('Digital download email failed', err, { orderId: orderIdStr }, { siteId: String(order.siteId) });
        }
    }

    // Clear cart
    await cart.clearCart();

    return {
        state: 'paid' as const,
        orderId: orderIdStr,
        paymentStatus: isCaptured ? 'paid' : 'authorized'
    };
}

export async function processGatewayPaymentHandler(req: Request, res: Response) {
    const orderId = req.query.orderId as string;
    if (!orderId) {
        return res.status(400).json({ error: 'Order ID is required' });
    }
    const source = req.query.source === 'callback' ? 'callback' : 'poll';
    try {
        const result = await processGatewayPayment(orderId, source);
        return res.status(200).json(result);
    } catch (error) {
        logCaught('Process payment failed', error, { gatewayOrderId: orderId });
        return res.status(500).json({ error: 'Failed to process payment' });
    }
}


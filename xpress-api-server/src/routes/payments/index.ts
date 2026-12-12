import express from 'express';
import { ObjectId } from 'mongodb';
import ejs from 'ejs';
import path from 'path';
import moment from 'moment';
import Razorpay from 'razorpay';
import { getDb } from '../../db';
import { logCaught, logInfo } from '../../lib/story-log';
import {
    pricePlanV2,
    razorpayInstance,
    verifyOrderSignature,
    verifySignature,
} from '../../services/payments/razorpay';
import { getBillingCurrency } from '../../services/payments/billing-currency';
import {
    fetchSubscriptionOrOrder,
    processSubscription,
} from '../../services/payments/process-subscription';
import { processOrder } from '../../services/payments/process-order';
import { sendThankYouEmail } from '../../services/payments/send-thank-you-email';

const router = express.Router();

const INITIATE_CHECKOUT_TEMPLATE = path.join(process.cwd(), 'views', 'initiate-checkout.ejs');
const INITIATE_DOMAIN_CHECKOUT_TEMPLATE = path.join(process.cwd(), 'views', 'initiate-domain-checkout.ejs');
const INITIATE_MANUAL_PAY_CHECKOUT_TEMPLATE = path.join(process.cwd(), 'views', 'initiate-manual-pay-checkout.ejs');
const THANK_YOU_EMAIL_TEMPLATE = path.join(process.cwd(), 'views', 'thankyou.ejs');
const CANCEL_EMAIL_TEMPLATE = path.join(process.cwd(), 'views', 'cancel.ejs');
const DOMAIN_SERVER_URL = process.env.DOMAIN_SERVER_URL || 'http://xpress-domains';

const bodyParsers = [express.json(), express.urlencoded({ extended: true })];

router.post('/subscription/sync', ...bodyParsers, async (req, res) => {

    try {
        const { subscriptionId, key } = req.body;
        if (key != '!qwe!183!456!712!000') {
            return res.status(400).send('Invalid key');
        }

        await processSubscription(subscriptionId);

        res.json({
            success: true,
            message: 'Subscription synced'
        });
    } catch (e) {
        logCaught('Subscription sync failed', e, { subscriptionId: req.body?.subscriptionId });
        res.status(500).send('Internal server error');
    }
});

router.post('/subscription/smart-sync', ...bodyParsers, async (req, res) => {
    try {
        const { siteId } = req.body;

        if (!siteId) {
            return res.status(400).send('Site ID is required');
        }

        const initiatedSubscription = await getDb().collection('initiated_subscriptions').findOne({
            siteId: String(siteId),
            createdAt: {
                $gte: new Date(Date.now() - 10 * 60 * 1000) // 10 minutes ago
            }
        });

        if (initiatedSubscription?.id) {
            const subscription = await fetchSubscriptionOrOrder(initiatedSubscription.id);
            if (subscription) {
                if (subscription.status === 'active' || subscription.status === 'authenticated') {
                    await processSubscription(String(initiatedSubscription.id));
                    logInfo('Clearing initiated subscription', { siteId }, { siteId });
                    await getDb().collection('initiated_subscriptions').deleteOne({ _id: initiatedSubscription._id });
                    logInfo('Initiated subscription cleared', { siteId }, { siteId });
                }
            }
        }

        return res.status(200).send('OK');
    } catch (e) {
        logCaught('Subscription smart sync failed', e, { siteId: req.body?.siteId });
        res.status(500).send('Internal server error');
    }
});

router.post('/subscription/cancel/:siteId', async (req, res) => {
    try {
        const { siteId } = req.params;
        const siteDoc = await getDb().collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) });
        if (!siteDoc) {
            return res.status(404).send('Site not found');
        }

        const customer = await getDb().collection('customers').findOne({ siteId });
        if (!customer) {
            return res.status(404).send('Customer not found');
        }

        const existingSubscriptionId = customer?.subscriptionId;

        if (!existingSubscriptionId) {
            return res.status(400).send('Site does not have a subscription');
        }

        if (String(existingSubscriptionId).startsWith('sub_') !== true) {
            return res.status(400).send('Subscription is not a Razorpay auto-pay subscription');
        }

        try {
            logInfo('Cancelling subscription', { siteId }, { siteId });
            await razorpayInstance.subscriptions.cancel(String(existingSubscriptionId), false);
        } catch (e: any) {
            const description = String(e?.error?.description || e?.description || e?.message || '').toLowerCase();
            const alreadyCancelled = description.includes('cancelled') || description.includes('canceled') || description.includes('not cancellable');
            if (!alreadyCancelled) {
                logCaught('Subscription cancel failed', e, { siteId }, { siteId });
                return res.status(500).send('Failed to cancel Razorpay subscription');
            }
        }

        logInfo('Subscription cancelled', { siteId }, { siteId });
        return res.json({
            success: true,
            message: 'Subscription cancelled'
        });
    } catch (e) {
        logCaught('Subscription cancel failed', e, { siteId: req.params?.siteId });
        res.status(500).send('Internal server error');
    }
});

router.post('/collect/process/domain-order', ...bodyParsers, async (req, res, next) => {
    try {
        let { redirectUri } = req.query;
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        const isSignatureValid = verifyOrderSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);
        if (!isSignatureValid) {
            return res.status(400).send('Invalid signature');
        }

        try {
            await processOrder(razorpay_order_id);
        } catch (e) {
            logCaught('Domain order processing failed', e, { orderId: razorpay_order_id });
        }

        if (redirectUri) {
            redirectUri = decodeURIComponent(redirectUri as string);
            res.redirect(redirectUri);
            return;
        }

        ejs.renderFile(THANK_YOU_EMAIL_TEMPLATE, {

        }, {}, function (err, str) {
            // Rendered HTML string
            if (err) {
                logCaught('Thank you page failed', err);
                next(err);
            } else {
                res.type('text/html').send(str);
            }
        });
    } catch (e) {
        logCaught('Domain order callback failed', e, { orderId: req.body?.razorpay_order_id });
        res.status(400).send({ error: (e as Error).message });
    }
});

router.post('/collect/process/domain-renewal', ...bodyParsers, async (req, res, next) => {
    try {
        let { redirectUri } = req.query;
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        const isSignatureValid = verifyOrderSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);
        if (!isSignatureValid) {
            return res.status(400).send('Invalid signature');
        }

        try {
            await processOrder(razorpay_order_id);
        } catch (e) {
            logCaught('Domain renewal processing failed', e, { orderId: razorpay_order_id });
        }

        if (redirectUri) {
            redirectUri = decodeURIComponent(redirectUri as string);
            res.redirect(redirectUri);
            return;
        }

        ejs.renderFile(THANK_YOU_EMAIL_TEMPLATE, {

        }, {}, function (err, str) {
            if (err) {
                logCaught('Thank you page failed', err);
                next(err);
            } else {
                res.type('text/html').send(str);
            }
        });
    } catch (e) {
        logCaught('Domain renewal callback failed', e, { orderId: req.body?.razorpay_order_id });
        res.status(400).send({ error: (e as Error).message });
    }
});

router.post('/collect/process/one-time-payment', ...bodyParsers, async (req, res, next) => {
    let { redirectUri } = req.query;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    const isSignatureValid = verifyOrderSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);
    if (!isSignatureValid) {
        return res.status(400).send('Invalid signature');
    }

    await processSubscription(razorpay_order_id);

    if (redirectUri) {
        redirectUri = decodeURIComponent(redirectUri as string);
        res.redirect(redirectUri);
        return;
    }
    
    ejs.renderFile(THANK_YOU_EMAIL_TEMPLATE, {
        
    }, {}, function (err, str) {
        // Rendered HTML string
        if (err) {
            logCaught('Thank you page failed', err);
            res.status(500).send('Internal server error: ' + err.message);
        } else {
            res.type('text/html').send(str);
        }
    });
});

router.post('/collect/process', ...bodyParsers, async (req, res, next) => {
    let { redirectUri } = req.query;
    const { razorpay_subscription_id, razorpay_payment_id, razorpay_signature } = req.body;
    const isSignatureValid = verifySignature(razorpay_subscription_id, razorpay_payment_id, razorpay_signature);
    if (!isSignatureValid) {
        return res.status(400).send('Invalid signature');
    }

    await processSubscription(razorpay_subscription_id);

    if (redirectUri) {
        redirectUri = decodeURIComponent(redirectUri as string);
        res.redirect(redirectUri);
        return;
    }
    
    ejs.renderFile(THANK_YOU_EMAIL_TEMPLATE, {
        
    }, {}, function (err, str) {
        // Rendered HTML string
        if (err) {
            logCaught('Thank you page failed', err);
            res.status(500).send('Internal server error: ' + err.message);
        } else {
            res.type('text/html').send(str);
        }
    });
});

router.get('/collect/callback/cancel', async (req, res, next) => {
    let { redirectUri } = req.query;
    if (redirectUri) {
        redirectUri = decodeURIComponent(redirectUri as string);
        res.redirect(redirectUri);
        return;
    }
    
    ejs.renderFile(CANCEL_EMAIL_TEMPLATE, {
        
    }, {}, function (err, str) {
        // Rendered HTML string
        if (err) {
            logCaught('Cancel page failed', err);
            next(err);
        } else {
            res.type('text/html').send(str);
        }
    });
});

router.post('/collect/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
        const rawBody = Buffer.from(req.body).toString('utf-8');
        const signature: string = req.headers['x-razorpay-signature'] as string;
        const validationResult = Razorpay.validateWebhookSignature(rawBody, signature, process.env.RAZORPAY_WEBHOOK_SECRET);

        if (validationResult === true) {
            const body = JSON.parse(rawBody);

            if (body?.payload?.subscription?.entity) {
                const subscription = body.payload.subscription.entity;
                if (subscription) {
                    await processSubscription(subscription.id);
                }
            }

            switch (body.event) {
                case 'subscription.created': {
                    try {
                        await sendThankYouEmail(body.payload.subscription?.notes?.siteId);
                    } catch (e) {
                        logCaught('Subscription thank you email failed', e, { siteId: body.payload.subscription?.notes?.siteId ? String(body.payload.subscription.notes.siteId) : undefined });
                    }
                    break;
                }
                case 'order.paid': {
                    try {
                        await new Promise((resolve, reject) => {
                            setTimeout(async () => {
                                try {
                                    const orderId = body?.payload?.order?.entity?.id;
                                    const processKey = body?.payload?.order?.entity?.notes?.processKey;

                                    switch (processKey) {
                                        case 'xpress-site-subscription-v3': {
                                            await processSubscription(orderId);
                                            break;
                                        }
                                        default: {
                                            await processOrder(orderId, 'webhook');
                                            break;
                                        }
                                    }

                                    resolve(true);
                                } catch (e) {
                                    logCaught('Paid order webhook failed', e, { orderId: body?.payload?.order?.entity?.id, siteId: body?.payload?.order?.entity?.notes?.siteId ? String(body.payload.order.entity.notes.siteId) : undefined });
                                    reject(e);
                                }
                            }, 0);
                        });
                    } catch (e) {
                        logCaught('Paid order webhook failed', e, { orderId: body?.payload?.order?.entity?.id });
                        throw e;
                    }

                    break;
                }
                default: {
                    logInfo('Unhandled payment webhook', { event: body?.event ? String(body.event) : undefined });
                    break;
                }
            }

        }
    } catch (e) {
        logCaught('Payment webhook failed', e);
        return res.status(500).send('Internal server error');
    }

    res.send('OK');
});

function getSiteIdFromRedirectUri(redirectUri: unknown): string {
    if (typeof redirectUri !== 'string' || !redirectUri) {
        return '';
    }
    try {
        return new URL(redirectUri).searchParams.get('siteId')?.trim() || '';
    } catch {
        const qIndex = redirectUri.indexOf('?');
        if (qIndex === -1) {
            return '';
        }
        return new URLSearchParams(redirectUri.slice(qIndex + 1)).get('siteId')?.trim() || '';
    }
}

router.get('/v2/subscribe', async (req, res, next) => {
    try {
        const { redirectUri, userId, manualPay } = req.query as any;
        let siteId = typeof req.query.siteId === 'string' ? req.query.siteId.trim() : '';
        if (!siteId) {
            siteId = getSiteIdFromRedirectUri(redirectUri);
        }

        const shouldManualRenew = manualPay === 'true';
        const shouldSetupAutoPay = shouldManualRenew === false;

        let plan = req.query.plan as string;
        let frequency = req.query.frequency as string;

        if (!userId) {
            return res.status(400).send('User ID is required');
        }

        if (!siteId) {
            return res.status(400).send('Site ID is required');
        }

        if (!/^[a-f\d]{24}$/i.test(siteId)) {
            return res.status(400).send('Invalid site ID');
        }

        if (!plan) {
            plan = 'litePlus';
        }

        if (!frequency) {
            frequency = 'monthly';
        }

        if (frequency !== 'monthly' && frequency !== 'yearly') {
            return res.status(400).send('Invalid frequency');
        }

        const siteDoc = await getDb().collection('sites').findOne(
            { _id: new ObjectId(siteId) },
            { projection: { 'meta.countryCode': 1 } },
        );
        const billingCurrency = getBillingCurrency(siteDoc?.meta?.countryCode);
        const planId =
            pricePlanV2[plan]?.[billingCurrency]?.[frequency as 'monthly' | 'yearly'];

        if (!planId) {
            return res.status(400).send('Invalid plan');
        }

        const planObj = await razorpayInstance.plans.fetch(planId);
        if (!planObj) {
            return res.status(400).send('Invalid plan');
        }

        // A user can own several sites; only the paying site's subscription may be replaced.
        const existingCustomers = await getDb().collection('customers').find({
            siteId
        }).sort({ 'subscription.created_at': -1 }).limit(1).toArray();

        let existingCustomer: any;
        if (existingCustomers.length > 0) {
            existingCustomer = existingCustomers[0];
        }

        const existingSubscriptionId = existingCustomer?.subscriptionId || null;
        const siteNotes = { siteId };

        const price = Number(planObj?.item?.amount) / 100;

        if (shouldSetupAutoPay === false) {
            let callback_url = `${process.env.CALLBACK_HOSTNAME}/collect/process/one-time-payment`;
            let cancel_url = `/collect/callback/cancel`;
            if (redirectUri) {
                callback_url = `${callback_url}?redirectUri=${encodeURIComponent(redirectUri as string)}`;
                cancel_url = `${cancel_url}?redirectUri=${encodeURIComponent(redirectUri as string)}`;
            }

            let expiryInDays = 30;

            switch (planObj.period) {
                case 'daily': {
                    expiryInDays = 1;
                    break;
                }
                case 'weekly': {
                    expiryInDays = 7;
                    break;
                }
                case 'monthly': {
                    expiryInDays = 30;
                    break;
                }
                case 'yearly': {
                    expiryInDays = 365;
                    break;
                }
            }

            let current_end: number = -1
            // if (existingCustomer?.subscription?.current_end > 0) {
            //     current_end = existingCustomer?.subscription?.current_end + (expiryInDays * 24 * 60 * 60);
            // } else {
            //     current_end = Math.ceil((new Date().getTime() / 1000)) + (expiryInDays * 24 * 60 * 60);
            // }
            current_end = Math.ceil((new Date().getTime() / 1000)) + (expiryInDays * 24 * 60 * 60);

    
            if (current_end < (new Date().getTime() / 1000)) {
                throw new Error(`Invalid expiry in days '${current_end}'`);
            }
            const created_at = Math.ceil((new Date().getTime() / 1000));
    
            logInfo('Creating subscription order', { userId: String(userId) });
            const order = await razorpayInstance.orders.create({
                amount: price * 100,
                currency: billingCurrency,
                notes: {
                    processKey: 'xpress-site-subscription-v3',
                    userId,
                    plan,
                    frequency,
                    planId,
                    price,
                    currencyISO: billingCurrency,
                    existingSubscriptionId,
                    shouldSetupAutoPay: String(shouldSetupAutoPay),
                    shouldManualRenew: String(shouldManualRenew),
                    current_end,
                    created_at,
                    ...siteNotes,
                }
            });

            await getDb().collection('initiated_subscriptions').updateOne({
                userId,
                siteId,
            }, {
                $set: {
                    type: 'order',
                    id: order.id,
                    createdAt: new Date()
                }
            }, { upsert: true });
            logInfo('Subscription order created', { userId: String(userId) });

            ejs.renderFile(INITIATE_MANUAL_PAY_CHECKOUT_TEMPLATE, {
                RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
                order_id: order.id,
                amount: order.amount,
                currency: order.currency,
                name: 'Xpress Site',
                description: 'Xpress Site - Subscription Payment',
                callback_url,
                cancel_url
            }, {}, function (err, str) {
                // Rendered HTML string
                if (err) {
                    logCaught('Checkout page failed', err, { userId: String(userId) });
                    next(err);
                } else {
                    res.type('text/html').send(str);
                }
            });

            return;
        }

        let callback_url = `${process.env.CALLBACK_HOSTNAME}/collect/process`;
        let cancel_url = `/collect/callback/cancel`;
        if (redirectUri) {
            callback_url = `${callback_url}?redirectUri=${encodeURIComponent(redirectUri as string)}`;
            cancel_url = `${cancel_url}?redirectUri=${encodeURIComponent(redirectUri as string)}`;
        }

        logInfo('Creating subscription', { userId: String(userId) });
        const subscription = await razorpayInstance.subscriptions.create({
            plan_id: planId,
            customer_notify: false,
            quantity: 1,
            total_count: frequency === 'yearly' ? 10 : 30,
            addons: [],
            notes: {
                processKey: 'xpress-site-subscription-v3',
                userId,
                plan,
                frequency,
                planId,
                price,
                currencyISO: billingCurrency,
                existingSubscriptionId,
                shouldSetupAutoPay: String(shouldSetupAutoPay),
                shouldManualRenew: String(shouldManualRenew),
                ...siteNotes,
            }
        });

        await getDb().collection('initiated_subscriptions').updateOne({
            userId,
            siteId,
        }, {
            $set: {
                type: 'subscription',
                id: subscription.id,
                createdAt: new Date()
            }
        }, { upsert: true });
        logInfo('Subscription created', { userId: String(userId) });

        const user = await getDb().collection('users').findOne({ _id: ObjectId.createFromHexString(userId) });

        if (!user) {
            return res.status(404).send('User not found');
        }

        ejs.renderFile(INITIATE_CHECKOUT_TEMPLATE, {
            RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
            subscription_id: subscription.id,
            name: 'Xpress Site',
            description: 'Xpress eCommerce Platform',
            callback_url,
            cancel_url,
            email: user?.email || ''
        }, {}, function (err, str) {
            // Rendered HTML string
            if (err) {
                logCaught('Checkout page failed', err, { userId: String(userId) });
                next(err);
            } else {
                res.type('text/html').send(str);
            }
        });
    } catch (e) {
        logCaught('Subscription checkout failed', e, { userId: req.query?.userId ? String(req.query.userId) : undefined });
        next(e);
    }
});

router.get('/domain/purchase/orders/:orderId', async (req, res, next) => {
    try {
        const siteId = req.query.siteId as string;
        const redirectUri = req.query.redirectUri as string;

        if (!siteId) {
            return res.status(400).send('Invalid request');
        }

        const domainOrder = await getDb().collection('domain_purchase_orders').findOne({
            _id: ObjectId.createFromHexString(req.params.orderId),
            siteId,
            status: 'pending'
        });

        if (!domainOrder) {
            return res.status(404).send('Domain order could not be processed or already processed');
        }

        const createdAtM = moment(domainOrder.createdAt);
        const nowM = moment.utc();
        const diffInMins = nowM.diff(createdAtM, 'minutes');

        if (diffInMins > 20) {
            return res.status(400).send('Link expired');
        }

        logInfo('Creating domain purchase checkout', { siteId, orderId: String(domainOrder._id) }, { siteId });
        const order = await razorpayInstance.orders.create({
            amount: domainOrder.price * 100,
            currency: 'INR',
            notes: {
                processKey: 'xpress-domain-purchase',
                orderId: domainOrder._id.toString(),
                siteId
            }
        });
        logInfo('Domain purchase checkout created', { siteId, orderId: String(domainOrder._id) }, { siteId });

        let callback_url = `${process.env.CALLBACK_HOSTNAME}/collect/process/domain-order`;

        if (redirectUri) {
            callback_url = `${callback_url}?redirectUri=${encodeURIComponent(redirectUri)}`;
        }

        let cancel_url = `/collect/callback/cancel`;
        if (redirectUri) {
            cancel_url = `${cancel_url}?redirectUri=${encodeURIComponent(redirectUri)}`;
        }

        ejs.renderFile(INITIATE_DOMAIN_CHECKOUT_TEMPLATE, {
            RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
            order_id: order.id,
            amount: order.amount,
            currency: order.currency,
            name: 'Xpress Site',
            description: 'Xpress Site - Domain Purchase',
            callback_url,
            cancel_url
        }, {}, function (err, str) {
            // Rendered HTML string
            if (err) {
                logCaught('Checkout page failed', err, { siteId, orderId: req.params.orderId }, { siteId });
                next(err);
            } else {
                res.type('text/html').send(str);
            }
        });
    } catch (e) {
        logCaught('Domain purchase checkout failed', e, { siteId: req.query.siteId, orderId: req.params.orderId }, { siteId: typeof req.query.siteId === 'string' ? req.query.siteId : null });
        next(e);
    }
})

router.get('/domain/renewal', async (req, res, next) => {
    try {
        const siteId = req.query.siteId as string;
        const domain = req.query.domain as string;
        const redirectUri = req.query.redirectUri as string;

        if (!siteId || !domain) {
            return res.status(400).send('Invalid request');
        }

        logInfo('Creating domain renewal checkout', { siteId }, { siteId });
        const createResponse = await fetch(`${DOMAIN_SERVER_URL}/api/v1/renew-orders`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ siteId, domain })
        });

        if (!createResponse.ok) {
            const errorBody = await createResponse.json().catch(() => ({} as any));
            return res.status(400).send(errorBody?.error || 'Failed to create renewal order');
        }

        const domainOrder = await createResponse.json();

        if (!domainOrder?._id || !domainOrder?.price) {
            return res.status(400).send('Failed to create renewal order');
        }

        const createdAtM = moment(domainOrder.createdAt);
        const nowM = moment.utc();
        const diffInMins = nowM.diff(createdAtM, 'minutes');

        if (diffInMins > 20) {
            return res.status(400).send('Link expired');
        }

        const order = await razorpayInstance.orders.create({
            amount: domainOrder.price * 100,
            currency: 'INR',
            notes: {
                processKey: 'xpress-domain-renewal',
                orderId: String(domainOrder._id),
                siteId
            }
        });
        logInfo('Domain renewal checkout created', { siteId, orderId: String(domainOrder._id) }, { siteId });

        let callback_url = `/collect/process/domain-renewal`;
        if (redirectUri) {
            callback_url = `${callback_url}?redirectUri=${encodeURIComponent(redirectUri)}`;
        }

        let cancel_url = `/collect/callback/cancel`;
        if (redirectUri) {
            cancel_url = `${cancel_url}?redirectUri=${encodeURIComponent(redirectUri)}`;
        }

        ejs.renderFile(INITIATE_DOMAIN_CHECKOUT_TEMPLATE, {
            RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
            order_id: order.id,
            amount: order.amount,
            currency: order.currency,
            name: 'Xpress Site',
            description: 'Xpress Site - Domain Renewal',
            callback_url,
            cancel_url
        }, {}, function (err, str) {
            if (err) {
                logCaught('Checkout page failed', err, { siteId }, { siteId });
                next(err);
            } else {
                res.type('text/html').send(str);
            }
        });
    } catch (e) {
        logCaught('Domain renewal checkout failed', e, { siteId: req.query.siteId }, { siteId: typeof req.query.siteId === 'string' ? req.query.siteId : null });
        next(e);
    }
})

router.get('/.well-known/apple-app-site-association', (req, res) => {
    res.json({
        "applinks": {
            "details": [
                {
                    "appIDs": ["EJ5FVN4P8E.site.xpress.app"],
                    "components": [
                        {
                            "/": "/collect/*",
                            "comment": "Matches payment collection URLs"
                        },
                    ]
                }
            ]
        }
    });
})

router.get('/payments/status', (req, res) => {
    res.send('Hello World - Payments, Version: ' + process.env.VERSION);
});

export default router;

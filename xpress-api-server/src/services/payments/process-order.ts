import { ObjectId } from 'mongodb';
import { getDb } from '../../db';
import { logCaught, logInfo } from '../../lib/story-log';
import { razorpayInstance } from './razorpay';

const DOMAIN_SERVER_URL = process.env.DOMAIN_SERVER_URL || 'http://xpress-domains';

export async function processOrder(orderId: string, source: 'webhook' | 'callback' = 'callback') {
    const order = await razorpayInstance.orders.fetch(orderId);
    if (!order) {
        throw new Error(`No order found by id '${orderId}'`);
    }

    if (order.notes?.processKey === 'xpress-domain-renewal') {
        const siteId = String(order.notes?.siteId);
        const domainOrderId = String(order.notes?.orderId);

        const domainOrder = await getDb().collection('domain_renewal_orders').findOneAndUpdate({
            _id: ObjectId.createFromHexString(domainOrderId),
            siteId,
            status: 'pending'
        }, {
            $set: {
                status: 'paid',
                paidAt: (new Date()),
                callbackSource: source
            }
        }, { returnDocument: 'before' });

        if (!domainOrder) {
            return;
        }

        logInfo('Marking domain renewal paid', { siteId, orderId: domainOrderId }, { siteId });

        await getDb().collection('purchased_domains').updateOne({
            siteId,
            domain: domainOrder.domain
        }, {
            $set: {
                processStatus: 'pending',
                lastUpdatedAt: (new Date())
            }
        });
        logInfo('Domain renewal marked paid', { siteId, orderId: domainOrderId }, { siteId });

        try {
            fetch(`${DOMAIN_SERVER_URL}/api/v1/domain/renew`, {
                method: 'POST',
                body: JSON.stringify({
                    orderId: domainOrderId,
                    siteId
                }),
                headers: {
                    'Content-Type': 'application/json'
                }
            }).catch(async (e) => {
                logCaught('Domain renewal request failed', e, { siteId, orderId: domainOrderId }, { siteId });

                await getDb().collection('domain_renewal_orders').updateOne({
                    _id: ObjectId.createFromHexString(domainOrderId),
                    siteId
                }, {
                    $set: {
                        retryCount: (domainOrder?.retryCount || 0) + 1
                    }
                });

                await getDb().collection('todo').insertOne({
                    type: 'domain-renewal-error',
                    date: (new Date()),
                    message: 'Error processing domain renewal',
                    payload: {
                        orderId: domainOrderId,
                        siteId,
                        razorpayOrderId: orderId,
                        domainName: domainOrder?.domain
                    }
                });
            });
        } catch (e) {
            logCaught('Domain renewal request failed', e, { siteId, orderId: domainOrderId }, { siteId });
        }

        return;
    }

    if (order.notes?.processKey !== 'xpress-domain-purchase') {
        return;
    }

    const siteId = String(order.notes?.siteId);
    const domainOrderId = String(order.notes?.orderId);

    const domainOrder = await getDb().collection('domain_purchase_orders').findOneAndUpdate({ 
        _id: ObjectId.createFromHexString(domainOrderId),
        siteId,
        status: 'pending'
    }, {
        $set: {
            status: 'paid',
            paidAt: (new Date()),
            callbackSource: source
        }
    }, { returnDocument: 'before' });

    if (domainOrder) {
        logInfo('Marking domain purchase paid', { siteId, orderId: domainOrderId }, { siteId });

        await getDb().collection('purchased_domains').updateOne({ 
            siteId,
            domain: domainOrder.domain
        }, {
            $set: {
                data: null,
                createdAt: (new Date()),
                processStatus: 'pending'
            }
        }, { upsert: true });
        logInfo('Domain purchase marked paid', { siteId, orderId: domainOrderId }, { siteId });

        try {
            fetch(`${DOMAIN_SERVER_URL}/api/v1/domain/buy`, {
                method: 'POST',
                body: JSON.stringify({
                    orderId: domainOrderId,
                    siteId
                }),
                headers: {
                    'Content-Type': 'application/json'
                }
            }).catch(async (e) => {
                logCaught('Domain purchase request failed', e, { siteId, orderId: domainOrderId }, { siteId });

                await getDb().collection('domain_purchase_orders').updateOne({ 
                    _id: ObjectId.createFromHexString(domainOrderId),
                    siteId
                }, {
                    $set: {
                        status: 'pending',
                        retryCount: (domainOrder?.retryCount || 0) + 1
                    }
                });
    
                await getDb().collection('todo').insertOne({
                    type: 'domain-order-error',
                    date: (new Date()),
                    message: 'Error processing domain order',
                    payload: {
                        orderId: domainOrderId,
                        siteId,
                        razorpayOrderId: orderId,
                        domainName: domainOrder?.domain
                    }
                });
            });
        } catch (e) {
            logCaught('Domain purchase request failed', e, { siteId, orderId: domainOrderId }, { siteId });
        }
    }
}

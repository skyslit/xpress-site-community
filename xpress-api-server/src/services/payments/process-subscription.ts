import { ObjectId } from 'mongodb';
import { getDb } from '../../db';
import { logCaught, logInfo } from '../../lib/story-log';
import { razorpayInstance } from './razorpay';

export async function fetchSubscriptionOrOrder(id: string) {
    if (String(id).startsWith('sub_') === true) {
        const subscription = await razorpayInstance.subscriptions.fetch(id);
        if (!subscription) {
            throw new Error(`No subscription found by id '${id}'`);
        }

        return subscription;
    } else if (String(id).startsWith('order_') === true) {
        const order = await razorpayInstance.orders.fetch(id);
        if (!order) {
            throw new Error(`No order found by id '${id}'`);
        }

        if (!order.notes?.planId) {
            throw new Error(`No plan id found in order notes '${id}'`);
        }

        const current_end = order?.notes?.current_end as number;
        const created_at = order?.notes?.created_at as number;
        if (!current_end) {
            throw new Error('No current end found in order notes');
        }

        const mockSubscription = {
            notes: {
                ...order.notes
            },
            status: order.status === 'paid' ? 'active' : 'created',
            id: order.id,
            current_end,
            created_at,
        };

        return mockSubscription;
    } else {
        throw new Error(`Invalid id '${id}'`);
    }
}

export async function processSubscription(subscriptionId: string) {
    const subscription = await fetchSubscriptionOrOrder(subscriptionId);
    if (!subscription) {
        throw new Error(`No subscription found by id '${subscriptionId}'`);
    }

    switch (subscription.notes?.processKey) {
        case 'xpress-site-subscription': {
            const siteId = String(subscription.notes?.siteId);
            if (siteId) {
                logInfo('Saving site subscription', { siteId, subscriptionId: subscription.id }, { siteId });
                await getDb().collection('customers').updateOne({
                    siteId
                }, {
                    $set: {
                        subscriptionId: subscription.id,
                        subscription
                    }
                }, { upsert: true });
                logInfo('Site subscription saved', { siteId, subscriptionId: subscription.id }, { siteId });
            }
            break;
        }
        case 'xpress-site-subscription-v3': {
            let filterIdentifier = 'userId';
            
            const siteId = subscription.notes?.siteId;
            const userId = subscription.notes?.userId;

            let filterValue = userId;

            if (siteId) {
                filterIdentifier = 'siteId';
                filterValue = siteId;
            }

            if (userId && (
                subscription.status === 'active' ||
                subscription.status === 'authenticated' || 
                subscription.status === 'pending' ||
                subscription.status === 'created' ||
                subscription.status === 'cancelled'
            )) {
                // Disabled this since some user complaints about not getting the site created immediately
                logInfo('Enabling site creation', { userId: String(userId), siteId: siteId ? String(siteId) : undefined }, { siteId: siteId ? String(siteId) : null });
                await getDb().collection('users').updateOne({
                    _id: ObjectId.createFromHexString(String(userId)),
                }, {
                    $set: {
                        canCreateSite: true,
                    }
                });
                logInfo('Site creation enabled', { userId: String(userId), siteId: siteId ? String(siteId) : undefined }, { siteId: siteId ? String(siteId) : null });
            } else {
                logInfo('Recording subscription mismatch', { userId: userId ? String(userId) : undefined, siteId: siteId ? String(siteId) : undefined }, { siteId: siteId ? String(siteId) : null });
                await getDb().collection('subscription_strange_error').insertOne({
                    userId: userId || null,
                    subscription: subscription || null
                });
                logInfo('Subscription mismatch recorded', { userId: userId ? String(userId) : undefined, siteId: siteId ? String(siteId) : undefined }, { siteId: siteId ? String(siteId) : null });
            }

            if (filterValue) {
                // A site can hold several customer records; update the newest, which is the one subscription state reads.
                const customersCollection = getDb().collection('customers');
                const existingCustomer = await customersCollection.findOne(
                    { [filterIdentifier]: filterValue },
                    siteId ? { sort: { 'subscription.created_at': -1 } } : {}
                );
                
                const updateData: any = {
                    subscription,
                    subscriptionId: subscription.id
                };
                
                if (siteId) {
                    updateData.siteId = siteId;
                } else if (existingCustomer?.siteId) {
                    updateData.siteId = existingCustomer.siteId;
                }

                // Always set userId - from subscription notes if available, otherwise preserve existing
                if (userId) {
                    updateData.userId = userId;
                } else if (existingCustomer?.userId) {
                    updateData.userId = existingCustomer.userId;
                }

                updateData.manualPay = String(subscriptionId).startsWith('order_');

                const subscriptionSiteId = updateData.siteId ? String(updateData.siteId) : null;
                const subscriptionUserId = updateData.userId ? String(updateData.userId) : undefined;
                logInfo('Saving customer subscription', { siteId: subscriptionSiteId, userId: subscriptionUserId, subscriptionId: subscription.id }, { siteId: subscriptionSiteId });
                const customerFilter = siteId && existingCustomer
                    ? { _id: existingCustomer._id }
                    : { [filterIdentifier]: filterValue };
                await customersCollection.updateOne(customerFilter, {
                    $set: updateData,
                }, { upsert: true });
                logInfo('Customer subscription saved', { siteId: subscriptionSiteId, userId: subscriptionUserId, subscriptionId: subscription.id }, { siteId: subscriptionSiteId });

                // Update site with isSubscriptionActive if siteId exists
                const finalSiteId = updateData.siteId || existingCustomer?.siteId;
                if (finalSiteId && (
                    subscription.status === 'active' ||
                    subscription.status === 'authenticated' ||
                    subscription.status === 'pending' ||
                    subscription.status === 'created'
                )) {
                    try {
                        logInfo('Activating site subscription', { siteId: String(finalSiteId) }, { siteId: String(finalSiteId) });
                        await getDb().collection('sites').updateOne({
                            _id: ObjectId.createFromHexString(String(finalSiteId))
                        }, {
                            $set: {
                                isSubscriptionActive: true,
                                activePlanId: subscription.notes?.plan,
                            }
                        });
                        logInfo('Site subscription activated', { siteId: String(finalSiteId) }, { siteId: String(finalSiteId) });
                    } catch (e) {
                        logCaught('Site subscription activation failed', e, { siteId: String(finalSiteId) }, { siteId: String(finalSiteId) });
                    }
                }
            }

            if (subscription?.notes?.existingSubscriptionId && String(subscription.notes.existingSubscriptionId).startsWith('sub_') === true) {
                const previousSiteId = siteId ? String(siteId) : null;
                try {
                    logInfo('Cancelling previous subscription', { siteId: previousSiteId, userId: userId ? String(userId) : undefined }, { siteId: previousSiteId });
                    await razorpayInstance.subscriptions.cancel(String(subscription.notes.existingSubscriptionId), false);
                    logInfo('Previous subscription cancelled', { siteId: previousSiteId, userId: userId ? String(userId) : undefined }, { siteId: previousSiteId });
                } catch (e) {
                    logCaught('Previous subscription cancel failed', e, { siteId: previousSiteId, userId: userId ? String(userId) : undefined }, { siteId: previousSiteId });
                }
            }
            break;
        }
        default: {
            const unknownSiteId = subscription?.notes?.siteId ? String(subscription.notes.siteId) : null;
            logInfo('Recording unknown subscription', { siteId: unknownSiteId, userId: subscription?.notes?.userId ? String(subscription.notes.userId) : undefined }, { siteId: unknownSiteId });
            await getDb().collection('subscription_strange_error').insertOne({
                type: 'unknown-subscription-type',
                subscription: subscription || null,
                date: (new Date()),
                processKey: subscription?.notes?.processKey || null,
            });
            logInfo('Unknown subscription recorded', { siteId: unknownSiteId, userId: subscription?.notes?.userId ? String(subscription.notes.userId) : undefined }, { siteId: unknownSiteId });

            break;
        }
    }
}

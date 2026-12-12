import moment from 'moment';
import { ObjectId } from 'mongodb';
import { getDb } from '../../db';
import { getPaymentsBaseUrl } from '../../lib/get-payments-base-url';

export async function cancelSiteSubscription(siteId: string, customerItemId: string) {
    if (!ObjectId.isValid(siteId)) {
        return { success: false, error: 'Invalid siteId format', status: 400 };
    }

    if (!ObjectId.isValid(customerItemId)) {
        return { success: false, error: 'Invalid customerItemId format', status: 400 };
    }

    const customer = await getDb().collection('customers').findOne({ siteId });

    if (!customer) {
        return { success: false, error: 'Customer not found', status: 404 };
    }

    if (!customer.subscription) {
        return { success: false, error: 'No subscription found for this customer', status: 400 };
    }

    if (customer.subscription.status === 'cancelled' || customer.userCancelled) {
        return { success: false, error: 'Your subscription is already cancelled', status: 400 };
    }

    if (customer.subscription.status !== 'active') {
        return { success: false, error: 'Subscription is not active', status: 400 };
    }

    const currentEndDate = customer.subscription.current_end;
    if (!currentEndDate) {
        return { success: false, error: 'No current end date found in subscription', status: 400 };
    }

    const paymentsBaseUrl = getPaymentsBaseUrl();
    const razorpayCancelResponse = await fetch(`${paymentsBaseUrl}/subscription/cancel/${siteId}`, {
        method: 'POST',
    });

    if (!razorpayCancelResponse.ok) {
        console.error('Failed to cancel Razorpay subscription', await razorpayCancelResponse.text());
        return { success: false, error: 'Failed to cancel Razorpay subscription', status: 500 };
    }

    const updateResult = await getDb().collection('customers').updateOne(
        {
            siteId,
            _id: ObjectId.createFromHexString(customerItemId),
        },
        {
            $set: {
                userCancelled: true,
                cancelledAt: moment.utc().toDate(),
                endDate: moment(currentEndDate * 1000).toDate(),
            },
        },
    );

    if (updateResult.modifiedCount === 0) {
        return { success: false, error: 'Failed to update customer subscription', status: 500 };
    }

    return {
        success: true,
        message: 'Subscription cancelled successfully',
        status: 200,
    };
}

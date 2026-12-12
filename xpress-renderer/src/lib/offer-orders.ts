import { ObjectId } from 'mongodb';
import { getDb } from '../db';
import { logCaught } from './story-log';

type AppliedOfferRef = { offerId?: string };

/**
 * Count one placed order against each distinct offer on it.
 * A failure is logged and does not fail order placement, matching coupon usesCount.
 */
export async function recordAppliedOfferOrders(
    siteId: string,
    offersApplied: AppliedOfferRef[] | undefined,
    orderId?: string,
): Promise<void> {
    const offerIds = [...new Set(
        (offersApplied ?? [])
            .map((entry) => (typeof entry?.offerId === 'string' ? entry.offerId : ''))
            .filter((offerId) => ObjectId.isValid(offerId)),
    )];

    for (const offerId of offerIds) {
        try {
            await getDb().collection('store-offers').updateOne(
                { _id: ObjectId.createFromHexString(offerId), siteId },
                { $inc: { ordersCount: 1 } },
            );
        } catch (error) {
            logCaught('Offer order count failed', error, { orderId, offerId }, { siteId });
        }
    }
}

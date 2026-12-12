import { getDb } from '../db';

/** Minimal shape for delivery-settings document (aligns with DATA_STRUCTURE.md). */
export type DeliverySettingsDoc = {
    siteId: string;
    deliveryOptions?: DeliveryOptionDoc[];
    internationalOption?: {
        internationalFee: number;
        expectedDeliveryDays?: number;
        hideExpectedDeliveryEta?: boolean;
        offerFreeDelivery?: boolean;
        minOrderValue?: number;
        disableInternationalDelivery?: boolean;
    };
    /** @deprecated use internationalOption.internationalFee */
    internationalFee?: number;
    storeAddress?: {
        name?: string;
        phone?: string;
        fullAddress?: string;
        pincode?: string;
        country?: string;
        state?: string;
        district?: string;
    };
    updatedAt?: Date;
};

export type DeliveryOptionDoc = {
    id?: string;
    title?: string;
    description?: string;
    offerFreeDelivery?: boolean;
    minOrderValue?: number;
    enabled?: boolean;
    isDefault?: boolean;
    expectedDeliveryDays?: number;
    hideExpectedDeliveryEta?: boolean;
    conditionalRates?: ConditionalRateEntryDoc[];
};

export type ConditionalRateEntryDoc = {
    isBaseFare?: boolean;
    isLastItem?: boolean;
    withinDistrict?: number;
    withinState?: number;
    outOfState?: number;
    lowerRangeGrams?: number;
    upperRangeGrams?: number;
};

const getCollection = () => getDb().collection<DeliverySettingsDoc>('delivery-settings');

/**
 * Find delivery settings by siteId.
 * Returns null if no document exists (caller treats as free shipping).
 */
export async function findBySiteId(siteId: string): Promise<DeliverySettingsDoc | null> {
    const doc = await getCollection().findOne({ siteId: String(siteId) });
    return doc ?? null;
}

import { getDb } from '../db';
import { getStoreCountry } from '../lib/store-currency';

/**
 * Enriches store settings document with computed properties
 * Internal function used by the repository
 */
function enrichStoreSettings(storeSettingsDoc: any): any {
    if (!storeSettingsDoc) {
        return null;
    }

    const paymentMethods = storeSettingsDoc.paymentMethods || [];
    const deliverySettings = storeSettingsDoc.deliverySettings || {};
    const tradePolicies = storeSettingsDoc.tradePolicies || {};
    const { isIndia } = getStoreCountry(storeSettingsDoc.countryData);

    // Payment method flags
    const codMethod = paymentMethods.find((m: any) => m && m.id === 'cod');
    const codEnabled = !!(codMethod && codMethod.isEnabled);

    const upiMethod = paymentMethods.find((m: any) => m && m.id === 'upi');
    const upiEnabled = !!(
        upiMethod &&
        upiMethod.isEnabled &&
        (upiMethod.isConnected !== false)
    );

    const stripeMethod = paymentMethods.find((m: any) => m && m.id === 'stripe');
    const stripeEnabled = !!(
        stripeMethod &&
        stripeMethod.isEnabled &&
        (stripeMethod.isConnected !== false)
    );

    const razorpayEnabled = paymentMethods.some((method: any) =>
        method &&
        method.id &&
        method.id !== 'cod' &&
        method.id !== 'upi' &&
        method.isEnabled &&
        method.isConnected !== false
    );

    const hasOtherPaymentMethods = !!(upiEnabled || razorpayEnabled);
    const acceptVisible = !!(codEnabled || upiEnabled || razorpayEnabled);
    const showPaymentBadges = storeSettingsDoc.displaySettings?.showPaymentBadges ?? true;

    // Delivery settings
    const freeShippingEnabled = !!(deliverySettings.freeDeliveryEnabled);
    const freeShippingMinOrderValue = (typeof deliverySettings.minOrderValue === 'number')
        ? deliverySettings.minOrderValue
        : null;

    // Trust signals (for checkout)
    const returnDays = tradePolicies.returnDays ?? 0;
    const hasReturnPolicy = !!(tradePolicies.returnEnabled && returnDays > 0);
    const showTrustSignals = freeShippingEnabled || upiEnabled || hasReturnPolicy;

    return {
        ...storeSettingsDoc,
        // Payment flags
        codEnabled,
        upiEnabled,
        stripeEnabled,
        razorpayEnabled,
        hasOtherPaymentMethods,
        acceptVisible,
        showPaymentBadges,
        isIndia,
        // Delivery
        freeShippingEnabled,
        freeShippingMinOrderValue,
        // Trust signals
        hasReturnPolicy,
        returnDays,
        showTrustSignals
    };
}

const getCollection = () => getDb().collection('store-settings');

/**
 * Find store settings by siteId and enrich with computed properties
 */
export async function findOne(siteId: string): Promise<any | null> {
    const storeSettingsDoc = await getCollection().findOne({
        siteId: String(siteId)
    });
    return enrichStoreSettings(storeSettingsDoc);
}


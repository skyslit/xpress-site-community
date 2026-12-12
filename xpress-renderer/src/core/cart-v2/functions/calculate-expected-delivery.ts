import { Cart } from "..";
import { getExpectedDelivery } from "../../../utils/get-expected-delivery";

/**
 * Expected dispatch window for the selected delivery option.
 * Uses the selected option when set; otherwise the store default, then the first enabled option.
 * Date comes from getExpectedDelivery: next dispatch + expected days, or today + expected days
 * when there is no next dispatch slot.
 * Not persisted — computed on loadFull for the API response only.
 */
export async function calculateExpectedDelivery(cart: Cart) {
    try {
        cart.data.expectedDelivery = null;

        const items = Array.isArray(cart?.data?.items) ? cart.data.items : [];
        if (items.length === 0) {
            return cart;
        }

        const isAllDigital = items.every((item) => item.normalizedProduct?.isDigital === true);
        if (isAllDigital) {
            return cart;
        }

        const deliverySettings = await cart.getDeliverySettings();
        const deliveryOptions = Array.isArray(deliverySettings?.deliveryOptions)
            ? deliverySettings.deliveryOptions
            : [];
        const enabledOptions = deliveryOptions.filter((option: { enabled?: boolean }) => option?.enabled !== false);
        const selectedId = typeof cart.data.selectedDeliveryOptionId === 'string'
            ? cart.data.selectedDeliveryOptionId
            : '';

        if (selectedId === 'international') {
            return cart;
        }

        const selectedOption = selectedId
            ? enabledOptions.find((item: { id?: string }) => item?.id === selectedId)
            : undefined;
        const option = selectedOption
            ?? enabledOptions.find((item: { isDefault?: boolean }) => item?.isDefault === true)
            ?? enabledOptions[0];

        if (!option) {
            return cart;
        }

        cart.data.expectedDelivery = getExpectedDelivery(new Date(), option);
    } catch {
        cart.data.expectedDelivery = null;
    }

    return cart;
}

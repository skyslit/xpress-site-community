import { Cart } from "..";
import { roundNumber } from "../utils/round-amount";

type FreeDeliveryRule = {
    offerFreeDelivery?: boolean;
    minOrderValue?: number;
};

/**
 * Remaining subtotal needed to hit free delivery.
 * Uses the selected delivery option when set; otherwise the store default.
 * Not persisted — computed on loadFull for the API response only.
 */
export async function calculateAmountToFreeDelivery(cart: Cart) {
    try {
        cart.data.amountToFreeDelivery = 0;
        cart.data.freeDeliveryMinOrderValue = 0;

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

        let rule: FreeDeliveryRule | undefined;
        if (selectedId === 'international') {
            rule = deliverySettings?.internationalOption;
        } else {
            const selectedOption = selectedId
                ? enabledOptions.find((option: { id?: string }) => option?.id === selectedId)
                : undefined;
            rule = selectedOption
                ?? enabledOptions.find((option: { isDefault?: boolean }) => option?.isDefault === true)
                ?? enabledOptions[0];
        }

        if (!rule || rule.offerFreeDelivery !== true) {
            return cart;
        }

        const minOrderValue = Number(rule.minOrderValue);
        if (!Number.isFinite(minOrderValue) || minOrderValue <= 0) {
            return cart;
        }

        const subtotalRaw = Number(cart?.data?.subtotal);
        const subtotal = Number.isFinite(subtotalRaw) ? subtotalRaw : 0;
        const remaining = roundNumber(minOrderValue - subtotal);
        cart.data.freeDeliveryMinOrderValue = minOrderValue;
        cart.data.amountToFreeDelivery = Number.isFinite(remaining) && remaining > 0 ? remaining : 0;
    } catch {
        cart.data.amountToFreeDelivery = 0;
        cart.data.freeDeliveryMinOrderValue = 0;
    }

    return cart;
}

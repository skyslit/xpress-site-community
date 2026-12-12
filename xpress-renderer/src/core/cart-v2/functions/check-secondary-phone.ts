import { Cart } from "..";

export async function checkSecondaryPhone(cart: Cart) {
    const storeSettings = await cart.getStoreSettings();
    const checkoutSettings = storeSettings?.checkoutSettings;

    const enabled = checkoutSettings?.enableSecondaryPhone === true;
    cart.data.isSecondaryPhoneEnabled = enabled;
    cart.data.isSecondaryPhoneRequired = enabled && checkoutSettings?.secondaryPhoneRequired === true;

    return cart;
}

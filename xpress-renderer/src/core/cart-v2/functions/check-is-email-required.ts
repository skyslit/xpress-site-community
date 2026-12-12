import { Cart } from "..";

export async function checkIsEmailRequired(cart: Cart) {
    const storeSettings = await cart.getStoreSettings();

    if (storeSettings?.checkoutSettings?.makeEmailOptional !== true) {
        cart.data.isEmailRequired = true;
        return cart;
    }

    const items = Array.isArray(cart?.data?.items) ? cart.data.items : [];
    cart.data.isEmailRequired = items.some((item) => item.normalizedProduct?.isDigital === true);

    return cart;
}

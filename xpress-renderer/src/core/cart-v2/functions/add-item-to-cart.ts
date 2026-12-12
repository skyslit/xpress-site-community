import { Cart, CartItemObj } from "..";
import { getAvailableStock, isStaleOptionLine } from "./get-available-stock";
import { InsufficientStockError } from "../errors/insufficient-stock-error";
import { roundNumber } from "../utils/round-amount";
import { newCartItemId, quantityForOption, sameCartLine } from "../utils/cart-line";

export async function addItemToCart(
    cart: Cart,
    product: any,
    quantity: number,
    extras: any,
    customPrice?: number,
    ignoreMinPurchaseQty?: boolean,
) {
    const productId = product._id.toString();

    cart.data.items = cart.data.items.filter((item: any) => {
        if (item.productId !== productId) return true;
        return !isStaleOptionLine(product, item.extras);
    });

    const existingItemIndex = cart.data.items.findIndex((item) => sameCartLine(item, productId, extras));
    const availableStock = await getAvailableStock(productId, extras?.optionSlug);

    if (existingItemIndex > -1) {
        const existingItem = cart.data.items[existingItemIndex];
        if (!existingItem.id) existingItem.id = newCartItemId();
        existingItem.quantity += quantity
        existingItem.lineAlerts = [];

        if (quantityForOption(cart.data.items, productId, extras) > availableStock) {
            throw new InsufficientStockError(`Insufficient stock. Only ${availableStock} item(s) available in stock for option ${extras?.Option || extras?.optionSlug}`, availableStock);
        }
    } else {
        const minPurchaseQty =
            !ignoreMinPurchaseQty &&
            cart.data.type !== 'in-app-sale' &&
            product.minPurchaseQtyEnabled === true &&
            Number(product.minPurchaseQty) >= 1
                ? Number(product.minPurchaseQty)
                : 0;
        if (minPurchaseQty >= 1 && quantity < minPurchaseQty) {
            throw new InsufficientStockError(`Minimum purchase quantity is ${minPurchaseQty}`, availableStock);
        }

        const price = roundNumber(quantity * product.price);
        const newItem: CartItemObj = {
            id: newCartItemId(),
            productId,
            quantity,
            extras: extras || {},
            price,
            unitPrice: product.price,
            unitPriceAtTheTimeOfAddingToCart: product.price,
            lineAlerts: [],
            name: product.name,
            image: product.images?.[0] || null,
            addedAt: new Date(),
            normalizedProduct: product,
            customPrice: customPrice ?? undefined
        };

        if (quantityForOption(cart.data.items, productId, extras) + quantity > availableStock) {
            throw new InsufficientStockError(`Insufficient stock. Only ${availableStock} item(s) available in stock for option ${extras?.Option || extras?.optionSlug}`, availableStock);
        }

        cart.data.items.push(newItem)
    }

    await cart.save();

    return cart;
}

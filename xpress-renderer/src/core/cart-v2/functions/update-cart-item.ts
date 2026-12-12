import { Cart } from "..";
import { getAvailableStock, isStaleOptionLine } from "./get-available-stock";
import { InsufficientStockError } from "../errors/insufficient-stock-error";
import { roundNumber } from "../utils/round-amount";
import { quantityForOption, sameCartLine } from "../utils/cart-line";
import { updateComboQuantity } from "./combo-quantity";

export async function updateCartItem(cart: Cart, product: any, quantity: number, extras: any, appliedOfferId?: string) {
    if (appliedOfferId && cart.data.items.some((item) => item.appliedOfferId === appliedOfferId)) {
        await updateComboQuantity(cart, appliedOfferId, quantity);
        return cart;
    }

    const productId = product._id.toString();
    const extrasKey = JSON.stringify(extras || {});

    cart.data.items = cart.data.items.filter((item: any) => {
        if (item.productId !== productId) return true;
        if (JSON.stringify(item.extras || {}) === extrasKey) return true;
        return !isStaleOptionLine(product, item.extras);
    });

    const existingItemIndex = cart.data.items.findIndex((item) => sameCartLine(item, productId, extras, appliedOfferId));

    if (existingItemIndex < 0) {
        throw new Error('Item not found in cart');
    }
 
    const availableStock = await getAvailableStock(productId, extras?.optionSlug);
    const currentItem = cart.data.items[existingItemIndex];
    const otherQuantity = quantityForOption(cart.data.items, productId, extras, currentItem);
    const room = Math.max(0, availableStock - otherQuantity);
    const currentQuantity = currentItem.quantity ?? 0;

    let resolvedQuantity = quantity
    if (quantity > currentQuantity && quantity > room) {
        if (room < 1) {
            throw new InsufficientStockError(`Insufficient stock. Only ${availableStock} item(s) available in stock for option ${extras?.Option || extras?.optionSlug}`, availableStock);
        }
        resolvedQuantity = room;
    }

    const minPurchaseQty =
        cart.data.type !== 'in-app-sale' &&
        product.minPurchaseQtyEnabled === true &&
        Number(product.minPurchaseQty) >= 1
            ? Number(product.minPurchaseQty)
            : 0;
    if (minPurchaseQty >= 1 && resolvedQuantity < minPurchaseQty) {
        resolvedQuantity = Math.min(minPurchaseQty, Math.max(room, 1));
    }

    currentItem.quantity = resolvedQuantity;
    currentItem.price = roundNumber(resolvedQuantity * currentItem.normalizedProduct.price);
    currentItem.lineAlerts = [];
    
    await cart.save();

    return cart;
}

export async function removeCartItem(cart: Cart, productId: string, extras: any, appliedOfferId?: string) {
    const existingItemIndex = cart.data.items.findIndex((item) => sameCartLine(item, productId, extras, appliedOfferId));
    
    if (existingItemIndex < 0) {
        throw new Error('Item not found in cart');
    }

    const offerApplicationId = cart.data.items[existingItemIndex].appliedOfferId;
    if (offerApplicationId) {
        // A combo is one unit: removing any member removes the whole set and its discount row.
        cart.data.items = cart.data.items.filter((item) => item.appliedOfferId !== offerApplicationId);
        cart.data.offersApplied = (cart.data.offersApplied ?? []).filter((entry) => entry.id !== offerApplicationId);
    } else {
        cart.data.items.splice(existingItemIndex, 1);
    }

    await cart.save();

    return cart;
}

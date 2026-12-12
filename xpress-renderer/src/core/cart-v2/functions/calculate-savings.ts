import { Cart } from "..";
import { roundNumber } from "../utils/round-amount";

function sellingUnitPrice(item: { normalizedProduct?: { price?: unknown } }): number {
    const price = Number(item?.normalizedProduct?.price);
    return Number.isFinite(price) && price > 0 ? price : 0;
}

function getCatalogUnitPrice(item: { appliedOfferId?: string; normalizedProduct?: { originalPrice?: unknown; price?: unknown } }): number {
    // A combo card strikes the selling total, not each product's MRP.
    if (item?.appliedOfferId) return sellingUnitPrice(item);

    const original = Number(item?.normalizedProduct?.originalPrice);
    if (Number.isFinite(original) && original > 0) return original;
    return sellingUnitPrice(item);
}

/** Catalog tax mode. Ignores the line flag, which a before-tax combo forces off. */
function catalogTax(product: any, taxSettings: any): { rate: number; includesTax: boolean } {
    if (taxSettings?.gstEnabled !== true) {
        return { rate: 0, includesTax: true };
    }

    let rate = Number(taxSettings?.defaultGstRate ?? 0);
    let includesTax = taxSettings?.taxInclusive === true;
    if (product?.useProductTaxSettings === true) {
        const productRate = Number(product?.gstRate);
        if (Number.isFinite(productRate)) rate = productRate;
        if (typeof product?.priceIncludesTax === 'boolean') includesTax = product.priceIncludesTax;
    }
    if (!Number.isFinite(rate) || rate < 0) rate = 0;
    return { rate, includesTax };
}

/** What this quantity would cost at the catalog price, with GST included. */
function catalogPayable(item: any, taxSettings: any): number {
    const qty = Math.max(0, Number(item?.quantity) || 0);
    const catalog = getCatalogUnitPrice(item) * qty;
    const { rate, includesTax } = catalogTax(item?.normalizedProduct, taxSettings);
    if (!includesTax && rate > 0) {
        return roundNumber(catalog + roundNumber(catalog * (rate / 100)));
    }
    return roundNumber(catalog);
}

function chargedAmount(item: any): number {
    const raw = Number(item?.finalPriceAfterTax);
    return Number.isFinite(raw) ? raw : 0;
}

/**
 * Product savings versus catalog payable prices, plus any cart-level coupon.
 * Delivery, handling, and payment fees are not part of the figure.
 * Not persisted — computed on loadFull for the API response only.
 */
export async function calculateSavings(cart: Cart) {
    try {
        const settings = await cart.getStoreSettings();
        const taxSettings = settings?.taxSettings;
        const items = Array.isArray(cart?.data?.items) ? cart.data.items : [];

        const productSavings = items.reduce((acc, item) => {
            return acc + catalogPayable(item, taxSettings) - chargedAmount(item);
        }, 0);

        const coupon = Number(cart?.data?.discount);
        const couponSavings = Number.isFinite(coupon) && coupon > 0 ? coupon : 0;
        const savings = roundNumber(productSavings + couponSavings);
        cart.data.savings = Number.isFinite(savings) && savings > 0 ? savings : 0;
    } catch {
        cart.data.savings = 0;
    }

    return cart;
}

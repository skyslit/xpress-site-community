/**
 * Returns whether product price should be hidden.
 * Global flag wins; otherwise falls back to product-level disablePrice.
 */
export function getHideProductPrice(product: any): boolean {
    if (product?.hideProductPriceGlobally === true) {
        return true;
    }
    return product?.disablePrice === true;
}

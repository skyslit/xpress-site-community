import { randomUUID } from 'crypto';
import type { CartItemObj } from '..';

export function newCartItemId(): string {
    return randomUUID();
}

/** Product + extras + offer application. A combo line of the same product stays separate from a plain line. */
export function sameCartLine(item: CartItemObj, productId: string, extras: any, appliedOfferId?: string): boolean {
    return item.productId === productId
        && JSON.stringify(item.extras || {}) === JSON.stringify(extras || {})
        && (item.appliedOfferId || '') === (appliedOfferId || '');
}

/** Quantity of a product/option across every line, so split lines share one stock figure. */
export function quantityForOption(items: CartItemObj[], productId: string, extras: any, except?: CartItemObj): number {
    const slug = extras?.optionSlug || '';
    return items.reduce((sum, item) => {
        if (except && item === except) return sum;
        if (item.productId !== productId) return sum;
        if ((item.extras?.optionSlug || '') !== slug) return sum;
        return sum + (item.quantity ?? 0);
    }, 0);
}

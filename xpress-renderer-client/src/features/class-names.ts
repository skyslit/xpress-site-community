let uniqueIdCounterMap: Record<string, number> = {};

function getUniqueId(idPrefix: string): string {
    if (!uniqueIdCounterMap[idPrefix]) {
        uniqueIdCounterMap[idPrefix] = 0;
    }
    uniqueIdCounterMap[idPrefix]++;
    return `${idPrefix}-${uniqueIdCounterMap[idPrefix]}`;
}

// Initialize analytics
export function initClassNames(): void {
    const buyNowButtons = document.querySelectorAll('[data-buy-now]');
    buyNowButtons.forEach(button => {
        button.classList.add('buy-now-button');
        if (!button.id) {
            button.id = getUniqueId('xp-buy-now');
        }
    });

    const addToCartButtons = document.querySelectorAll('[data-add-to-cart]');
    addToCartButtons.forEach(button => {
        button.classList.add('add-to-cart-button');
        if (!button.id) {
            button.id = getUniqueId('xp-add-to-cart');
        }
    });

    const shareProductButtons = document.querySelectorAll('[data-share-product]');
    shareProductButtons.forEach(button => {
        button.classList.add('share-product-button');
        if (!button.id) {
            button.id = getUniqueId('xp-share-product');
        }
    });

    const trackOrderOpenButtons = document.querySelectorAll('[data-track-order-open]');
    trackOrderOpenButtons.forEach(button => {
        button.classList.add('track-order-open-button');
        if (!button.id) {
            button.id = getUniqueId('xp-track-order-open');
        }
    });

    const trackOrderSubmitButtons = document.querySelectorAll('[data-track-order-submit]');
    trackOrderSubmitButtons.forEach(button => {
        button.classList.add('track-order-submit-button');
        if (!button.id) {
            button.id = getUniqueId('xp-track-order-submit');
        }
    });

    const couponApplyButtons = document.querySelectorAll('[data-coupon-apply-button]');
    couponApplyButtons.forEach(button => {
        button.classList.add('coupon-apply-button');
        if (!button.id) {
            button.id = getUniqueId('xp-coupon-apply');
        }
    });

    const checkoutButtons = document.querySelectorAll('[data-checkout-button]');
    checkoutButtons.forEach(button => {
        button.classList.add('checkout-button');
        if (!button.id) {
            button.id = getUniqueId('xp-checkout');
        }
    });
}

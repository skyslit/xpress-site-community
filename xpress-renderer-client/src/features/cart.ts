import { fetchComboOffers, openComboOfferModal, type ComboOfferDetail } from './combo-offer-modal';
import { confirmDialog, type ConfirmDialogItem } from './confirm-dialog';
import { getCurrencySymbol, getTaxLabel } from './currency';

// Cart API endpoints
const CART_API = {
    create: '/store/cart',
    get: '/store/cart',
    addItem: '/store/cart/items',
    updateItem: '/store/cart/items',
    removeItem: '/store/cart/items'
};

/**
 * Same coupon endpoints and apply/remove payload shape as `CheckoutPage` in `features/checkout.ts`.
 * Logic is duplicated here (not a shared module) to keep the cart bundle small; change both if the API changes.
 */
const COUPON_API = {
    apply: '/store/coupons/apply',
    remove: '/store/coupons/remove',
};

type AppliedCouponInfo = {
    code?: string;
    discountType?: string;
    discountAmount?: number;
};

function getAppliedCouponsFromCart(cart: unknown): AppliedCouponInfo[] {
    const c = cart as { coupons?: unknown[]; couponIds?: unknown[]; couponCode?: string };
    if (Array.isArray(c?.coupons) && c.coupons.length > 0) {
        return c.coupons.filter((entry): entry is AppliedCouponInfo => !!entry && typeof entry === 'object');
    }
    if (Array.isArray(c?.couponIds) && c.couponIds.length > 0) {
        const code = typeof c.couponCode === 'string' ? c.couponCode.trim() : '';
        return code ? [{ code }] : [{}];
    }
    return [];
}

function formatAppliedCouponMessage(coupons: AppliedCouponInfo[]): string {
    const codes = coupons.map((c) => String(c?.code ?? '').trim()).filter(Boolean);
    if (codes.length === 1) return `${codes[0]} is applied`;
    if (codes.length > 1) return `${codes.join(', ')} applied`;
    return 'Coupon applied';
}

function formatCouponDiscountDetail(coupon: AppliedCouponInfo): string {
    const amount = Number(coupon.discountAmount);
    if (!Number.isFinite(amount)) return '';
    if (coupon.discountType === 'percentage') return `${amount}% off`;
    if (coupon.discountType === 'fixed') return `${formatRupee(amount)} off`;
    return '';
}

/** Line total from cart-v2 (`price` / `finalPriceAfterTax` already include quantity and tax). */
function getCartItemLineTotal(item: { finalPriceAfterTax?: number; price?: number }): number {
    const raw = item.finalPriceAfterTax ?? item.price ?? 0;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
}

function formatRupee(amount: number): string {
    const n = Number(amount);
    const value = Number.isFinite(n) ? n : 0;
    return `${getCurrencySymbol()}${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Catalog compare-at line total (unit MSRP × qty). Not a cart-v2 total; only for strikethrough when
 * the product snapshot has `originalPrice`. Remove when API exposes `originalLineTotal` on cart lines.
 */
function getCatalogCompareAtLineTotal(item: {
    quantity?: number;
    originalPrice?: unknown;
    normalizedProduct?: { originalPrice?: unknown };
}): number | null {
    const unitRaw = item?.originalPrice ?? item?.normalizedProduct?.originalPrice;
    const unit = Number(unitRaw);
    if (!Number.isFinite(unit) || unit <= 0) return null;
    const qty = Math.max(0, Number(item?.quantity) || 0);
    if (qty <= 0) return null;
    return unit * qty;
}

function getPrimaryAppliedCouponCode(cart: unknown, fallback = ''): string {
    const coupons = getAppliedCouponsFromCart(cart);
    const last = coupons[coupons.length - 1];
    const code = String(last?.code ?? '').trim();
    return code || fallback;
}

function normalizeCouponCode(raw: string): string {
    return String(raw ?? '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
}

// Helper to get cart ID from cookie
function getCartId(): string | null {
    const match = document.cookie.match(/cartId=([^;]+)/);
    return match ? match[1] : null;
}

// Helper to get total item count from cart
function getCartItemCount(cart: any): number {
    if (!cart || !cart.items) return 0;
    return cart.items.reduce((total: number, item: any) => total + item.quantity, 0);
}

/** Server may flag removed catalog rows as productDeleted or productUnavailable (GET enrich). */
function isUnavailableCatalogLine(item: any): boolean {
    return item?.productDeleted === true || item?.productUnavailable === true;
}

// Update cart count in header
function updateCartCount(count: number) {
    const cartCountElements = document.querySelectorAll('[data-cart-count]');
    cartCountElements.forEach(element => {
        element.textContent = count.toString();
        // Hide if count is 0
        if (count === 0) {
            element.classList.add('hidden');
        } else {
            element.classList.remove('hidden');
        }
    });
}

// Helper functions for component-level feedback states
function setLoadingState(element: HTMLElement): void {
    element.setAttribute('data-loading', 'true');
    element.removeAttribute('data-success');
    element.removeAttribute('data-failed');
}

function setSuccessState(element: HTMLElement): void {
    element.setAttribute('data-success', 'true');
    element.removeAttribute('data-loading');
    element.removeAttribute('data-failed');
}

function setFailedState(element: HTMLElement): void {
    element.setAttribute('data-failed', 'true');
    element.removeAttribute('data-loading');
    element.removeAttribute('data-success');
}

function clearState(element: HTMLElement): void {
    element.removeAttribute('data-loading');
    element.removeAttribute('data-success');
    element.removeAttribute('data-failed');
}

function resetBuyNowButton(button: HTMLElement): void {
    button.removeAttribute('disabled');
    button.removeAttribute('aria-busy');
    button.removeAttribute('aria-disabled');
    button.removeAttribute('data-loading');
}

function setBuyNowLoading(button: HTMLElement, loading: boolean): void {
    if (loading) {
        button.setAttribute('disabled', 'true');
        button.setAttribute('aria-busy', 'true');
        button.setAttribute('aria-disabled', 'true');
        button.setAttribute('data-loading', 'true');
    } else {
        resetBuyNowButton(button);
    }
}

// Cart Manager Class
let cartDocumentListenersBound = false;

export class CartManager {
    private addToCartButtons: NodeListOf<HTMLElement>;
    private quantityInputs: NodeListOf<HTMLInputElement>;
    private quantityIncreaseButtons: NodeListOf<HTMLElement>;
    private quantityDecreaseButtons: NodeListOf<HTMLElement>;
    private removeItemButtons: NodeListOf<HTMLElement>;
    private cart: any = null;
    private loading: boolean = false;

    constructor() {
        this.init();
    }

    private init(): void {
        // Find all cart-related elements
        this.addToCartButtons = document.querySelectorAll('[data-add-to-cart]');
        const universalAddToCartButtons = document.querySelectorAll('[data-add-to-cart-button]');
        this.quantityInputs = document.querySelectorAll('[data-quantity-input]');
        this.quantityIncreaseButtons = document.querySelectorAll('[data-quantity-increase]');
        this.quantityDecreaseButtons = document.querySelectorAll('[data-quantity-decrease]');
        this.removeItemButtons = document.querySelectorAll('[data-remove-cart-item]');

        // Attach event listeners
        this.addToCartButtons.forEach(button => {
            button.addEventListener('click', (e) => this.handleAddToCart(e));
        });

        // Universal add-to-cart buttons (minimal attributes)
        universalAddToCartButtons.forEach(button => {
            button.addEventListener('click', (e) => this.handleUniversalAddToCart(e));
        });

        this.quantityInputs.forEach(input => {
            input.addEventListener('change', (e) => this.handleQuantityChange(e));
            input.addEventListener('input', (e) => this.handleQuantityInput(e));
        });

        this.quantityIncreaseButtons.forEach(button => {
            button.addEventListener('click', (e) => this.handleQuantityIncrease(e));
        });

        this.quantityDecreaseButtons.forEach(button => {
            button.addEventListener('click', (e) => this.handleQuantityDecrease(e));
        });

        this.removeItemButtons.forEach(button => {
            button.addEventListener('click', (e) => this.handleRemoveItem(e));
        });

        const buyNowButtons = document.querySelectorAll('[data-buy-now]');
        buyNowButtons.forEach(button => {
            button.addEventListener('click', (e) => this.handleBuyNowClick(e));
        });

        document.querySelectorAll('[data-combo-offer-price]').forEach(button => {
            if (button.hasAttribute('data-combo-bound')) return;
            button.setAttribute('data-combo-bound', 'true');
            button.addEventListener('click', (e) => this.handleComboOffer(e));
        });

        if (!cartDocumentListenersBound) {
            cartDocumentListenersBound = true;

            // Reset before bfcache snapshot (sync reset after location.href is not reliable).
            window.addEventListener('pagehide', () => {
                document.querySelectorAll('[data-buy-now]').forEach((btn) => {
                    resetBuyNowButton(btn as HTMLElement);
                });
            });

            // Listen for cart updates to refresh cart count
            document.addEventListener('cart-updated', () => {
                // Reload cart to get latest count
                this.loadCart();
            });
        }

        // Load cart on initialization
        this.loadCart();
    }

    private async loadCart(): Promise<void> {
        try {
            const cartId = getCartId();
            if (!cartId) {
                updateCartCount(0);
                return;
            }

            const response = await fetch(`${CART_API.get}?cartId=${cartId}&noDeliveryFee=true`);
            if (response.ok) {
                const data = await response.json();
                this.cart = data.cart;
                updateCartCount(getCartItemCount(this.cart));
            } else {
                updateCartCount(0);
            }
        } catch (error) {
            console.error('Error loading cart:', error);
            updateCartCount(0);
        }
    }

    private async createCart(): Promise<string | null> {
        try {
            const response = await fetch(CART_API.create, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                if (errorData?.error === 'store_temporarily_closed') {
                    window.location.reload();
                    return null;
                }
                throw new Error('Failed to create cart');
            }

            const data = await response.json();
            return data.cartId;
        } catch (error) {
            console.error('Error creating cart:', error);
            return null;
        }
    }

    private async handleAddToCart(event: Event): Promise<void> {
        if (this.loading) return;

        const button = event.currentTarget as HTMLElement;
        // Hard-stop if button is disabled (eg: out of stock UI)
        const isDisabled =
            button.hasAttribute('disabled') ||
            button.getAttribute('aria-disabled') === 'true' ||
            button.getAttribute('data-stock-disabled') === 'true' ||
            ((button as any).disabled === true);
        if (isDisabled) return;

        const wasInitiallyDisabled = button.hasAttribute('disabled');
        const productId = button.getAttribute('data-product-id');
        const productSlug = button.getAttribute('data-product-slug');
        
        if (!productId) {
            console.error('Product ID not found');
            return;
        }

        // Get quantity from input if available
        let quantity = 1;
        const quantityInput = button.closest('[data-product-container]')?.querySelector('[data-quantity-input]') as HTMLInputElement;
        if (quantityInput) {
            quantity = parseInt(quantityInput.value) || 1;
        }

        // Get product options/extras if available
        const extras: any = {};
        const selectedOption = button.closest('[data-product-container]')?.querySelector('[data-option-slug].active, [data-option-slug][aria-selected="true"]') as HTMLElement;
        if (selectedOption) {
            const optionTitle = selectedOption.getAttribute('data-option-title') || selectedOption.textContent?.trim();
            const optionSlug = selectedOption.getAttribute('data-option-slug');
            if (optionTitle && optionSlug) {
                extras.optionSlug = optionSlug;
                extras[selectedOption.getAttribute('data-option-title-key') || 'Size'] = optionTitle;
            }
        }

        // Get customisation if available
        const customisationInput = button.closest('[data-product-container]')?.querySelector('[data-customisation-input]') as HTMLInputElement;
        if (customisationInput && customisationInput.value.trim()) {
            extras.customisation = customisationInput.value.trim();
        }

        this.loading = true;
        button.setAttribute('disabled', 'true');
        // Preserve original HTML (PDP buttons contain icons/spans)
        const originalHtml = button.innerHTML;
        button.setAttribute('aria-busy', 'true');
        
        // Set loading state on button and product container
        setLoadingState(button);
        const productContainer = button.closest('[data-product-container]') as HTMLElement;
        if (productContainer) {
            setLoadingState(productContainer);
        }

        try {
            let cartId = getCartId();
            
            // Create cart if it doesn't exist
            if (!cartId) {
                cartId = await this.createCart();
                if (!cartId) {
                    throw new Error('Failed to create cart');
                }
            }

            // Add item to cart
            const response = await fetch(CART_API.addItem, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId,
                    quantity,
                    extras: Object.keys(extras).length > 0 ? extras : undefined
                })
            });

            try {
                const trackerId = globalThis.getTrackerId();
                const analyticsManager = globalThis.getAnalyticsManager();
                analyticsManager.core.pushEvents([
                    {
                        type: 'add_to_cart',
                        payload: {
                            productId,
                            trackerId: trackerId || undefined
                        }
                    }
                ]);
            } catch (e) {
                console.error('Error pushing add to cart event:', e);
            }

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                if (errorData?.error === 'store_temporarily_closed') {
                    window.location.reload();
                    return;
                }
                throw new Error('Failed to add item to cart');
            }

            const data = await response.json();
            this.cart = data.cart;
            updateCartCount(getCartItemCount(this.cart));

            try {
                if (globalThis.__integrationMeta.meta_pixel === true) {
                    // @ts-ignore
                    if (typeof fbq === 'function') {
                        // @ts-ignore
                        fbq('track', 'AddToCart');
                        if (globalThis?.debugMode === true) {
                            console.log('AddToCart tracked');
                        }
                    }
                }
            } catch (e) {
                console.error(e);
            }
    
            // Dispatch cart-updated event for product details page to refresh stock
            setTimeout(() => {
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
            }, 50);

            // Set success state
            setSuccessState(button);
            if (productContainer) {
                setSuccessState(productContainer);
            }

            // Show success message (pass originalText so it restores correctly)
            this.showSuccessMessage(button, 'Added to cart!', originalHtml);
            
            // Show checkout now message
            this.showCheckoutMessage(productContainer);

        } catch (error) {
            console.error('Error adding to cart:', error);
            
            // Set failed state
            setFailedState(button);
            if (productContainer) {
                setFailedState(productContainer);
            }
            
            this.showErrorMessage(button, 'Failed to add to cart', originalHtml);
        } finally {
            this.loading = false;
            if (!wasInitiallyDisabled) {
                button.removeAttribute('disabled');
            }
            button.removeAttribute('aria-busy');
            // Don't restore text here - showSuccessMessage/showErrorMessage handles it
        }
    }

    private handleBuyNowClick(event: Event): void {
        event.preventDefault();
        const button = event.currentTarget as HTMLElement;

        const productId = button.getAttribute('data-product-id');
        if (!productId) return;

        // Prevent double-submits while the new page is loading (server-side latency).
        const isAlreadyBusy =
            button.hasAttribute('disabled') ||
            button.getAttribute('aria-busy') === 'true' ||
            button.getAttribute('data-loading') === 'true';
        if (isAlreadyBusy) return;

        // Loading visuals are driven by disabled + data-loading in template CSS.
        setBuyNowLoading(button, true);

        const productContainer = button.closest('[data-product-container]');
        let quantity = 1;
        const quantityInput = productContainer?.querySelector('[data-quantity-input]') as HTMLInputElement;
        if (quantityInput) {
            quantity = parseInt(quantityInput.value, 10) || 1;
        }

        let optionSlug: string | null = null;
        const selectedOption = productContainer?.querySelector('[data-option-slug].active, [data-option-slug][aria-selected="true"]') as HTMLElement;
        if (selectedOption) {
            optionSlug = selectedOption.getAttribute('data-option-slug');
        }

        let customisation: string | null = null;
        const customisationInput = productContainer?.querySelector('[data-customisation-input]') as HTMLInputElement;
        if (customisationInput && customisationInput.value.trim()) {
            customisation = customisationInput.value.trim();
        }

        const params = new URLSearchParams();
        params.set('quantity', String(quantity));
        if (optionSlug) params.set('optionSlug', optionSlug);
        if (customisation) params.set('customisation', customisation);

        try {
            const sessionId = globalThis.getAnalyticsManager()?.core?.getSessionId();
            if (sessionId) {
                params.set('sid', sessionId);
            }

            const trackerId = globalThis.getTrackerId();
            if (trackerId) {
                params.set('trk', trackerId);
            }
        } catch (e) {

        }

        const query = params.toString();
        const url = '/buy-now/' + encodeURIComponent(productId) + (query ? '?' + query : '');
        window.location.href = url;
    }

    private async handleQuantityChange(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement;
        if (input.closest('[data-cart-page]')) return;

        const quantity = parseInt(input.value) || 0;
        const min = parseInt(input.getAttribute('min') || '1');
        const max = parseInt(input.getAttribute('max') || '999');

        // Clamp value
        const clampedQuantity = Math.max(min, Math.min(max, quantity));
        input.value = clampedQuantity.toString();

        // Keep any nearby quantity display in sync (used on PDP + cart UI)
        const displaySpan = input.parentElement?.querySelector('[data-quantity-display]') as HTMLElement;
        if (displaySpan) {
            displaySpan.textContent = clampedQuantity.toString();
        }

        // Update cart if this is a cart item
        const productId = input.getAttribute('data-product-id');
        const itemExtras = this.getItemExtras(input);
        
        if (productId) {
            await this.updateCartItem(productId, clampedQuantity, itemExtras, this.appliedOfferIdFrom(input));
        }
    }

    private handleQuantityInput(event: Event): void {
        const input = event.target as HTMLInputElement;
        // Allow typing, validation happens on change
    }

    private async handleQuantityIncrease(event: Event): Promise<void> {
        const button = event.currentTarget as HTMLElement;
        if (button.closest('[data-cart-page]')) return;

        const input = button.parentElement?.querySelector('[data-quantity-input]') as HTMLInputElement;
        
        if (!input) return;

        const currentValue = parseInt(input.value) || 1;
        const max = parseInt(input.getAttribute('max') || '999');
        const newValue = Math.min(currentValue + 1, max);
        
        input.value = newValue.toString();

        const displaySpan = button.parentElement?.querySelector('[data-quantity-display]') as HTMLElement;
        if (displaySpan) {
            displaySpan.textContent = newValue.toString();
        }

        // Update cart if this is a cart item
        const productId = input.getAttribute('data-product-id');
        const itemExtras = this.getItemExtras(input);
        
        if (productId) {
            await this.updateCartItem(productId, newValue, itemExtras, this.appliedOfferIdFrom(input));
        }
    }

    private async handleQuantityDecrease(event: Event): Promise<void> {
        const button = event.currentTarget as HTMLElement;
        if (button.closest('[data-cart-page]')) return;

        const input = button.parentElement?.querySelector('[data-quantity-input]') as HTMLInputElement;
        
        if (!input) return;

        const currentValue = parseInt(input.value) || 1;
        const min = parseInt(input.getAttribute('min') || '1');
        const newValue = Math.max(currentValue - 1, min);
        
        input.value = newValue.toString();

        const displaySpan = button.parentElement?.querySelector('[data-quantity-display]') as HTMLElement;
        if (displaySpan) {
            displaySpan.textContent = newValue.toString();
        }

        // Update cart if this is a cart item
        const productId = input.getAttribute('data-product-id');
        const itemExtras = this.getItemExtras(input);
        
        if (productId) {
            await this.updateCartItem(productId, newValue, itemExtras, this.appliedOfferIdFrom(input));
        }
    }

    private async handleRemoveItem(event: Event): Promise<void> {
        const button = event.currentTarget as HTMLElement;
        const productId = button.getAttribute('data-product-id');
        
        if (!productId) {
            console.error('Product ID not found');
            return;
        }

        const itemExtras = this.getItemExtras(button);
        
        button.setAttribute('disabled', 'true');
        
        try {
            await this.removeCartItem(productId, itemExtras, this.appliedOfferIdFrom(button));
            // Remove the item from DOM if it's in a cart view
            const itemContainer = button.closest('[data-cart-item]');
            if (itemContainer) {
                itemContainer.remove();
            }
        } catch (error) {
            console.error('Error removing item:', error);
            button.removeAttribute('disabled');
        }
    }

    private getItemExtras(element: HTMLElement): any {
        const container = element.closest('[data-cart-item]') || element.closest('[data-product-container]');
        if (!container) return {};

        const extras: any = {};
        const optionSlug = container.getAttribute('data-option-slug');
        if (optionSlug) {
            extras.optionSlug = optionSlug;
        }

        return extras;
    }

    /** Offer application id of the cart line an element sits in, so updates hit the combo line, not a plain one. */
    private appliedOfferIdFrom(element: HTMLElement): string | undefined {
        const container = element.closest('[data-cart-item]') as HTMLElement | null;
        return container?.getAttribute('data-applied-offer-id') || undefined;
    }

    /** PDP "Add all": open the combo modal; it adds the current product and applies the offer. */
    private handleComboOffer(event: Event): void {
        const button = event.currentTarget as HTMLElement;
        if (button.hasAttribute('data-combo-continue')) {
            window.location.href = '/cart';
            return;
        }
        const card = button.closest('[data-combo-offer]') as HTMLElement | null;
        const offerId = card?.getAttribute('data-offer-id');
        const productRoot = button.closest('[data-product-container]') as HTMLElement | null;
        const productButton = productRoot?.querySelector('[data-add-to-cart]') as HTMLElement | null;
        const productId = productButton?.getAttribute('data-product-id');
        if (!offerId || !productId) return;

        // Carry the current PDP selection into the modal so the shopper does not pick it twice.
        const anchorExtras: Record<string, unknown> = {};
        const selectedOption = productRoot?.querySelector('[data-option-slug].active, [data-option-slug][aria-selected="true"]') as HTMLElement | null;
        const optionSlug = selectedOption?.getAttribute('data-option-slug');
        if (optionSlug) anchorExtras.optionSlug = optionSlug;
        const customisationInput = productRoot?.querySelector('[data-customisation-input]') as HTMLInputElement | null;
        if (customisationInput && customisationInput.value.trim()) {
            anchorExtras.customisation = customisationInput.value.trim();
        }

        const originalHtml = button.innerHTML;
        openComboOfferModal({
            offerId,
            productId,
            mode: 'pdp',
            anchorExtras,
            onApplied: (cart) => {
                this.cart = cart;
                updateCartCount(getCartItemCount(cart));
                button.textContent = 'Continue to cart →';
                button.setAttribute('data-combo-continue', '');
                window.setTimeout(() => {
                    if (!button.hasAttribute('data-combo-continue')) return;
                    button.innerHTML = originalHtml;
                    button.removeAttribute('data-combo-continue');
                }, 4000);
            },
        });
    }

    private async updateCartItem(productId: string, quantity: number, extras: any, appliedOfferId?: string): Promise<void> {
        try {
            const cartId = getCartId();
            if (!cartId) return;

            const response = await fetch(CART_API.updateItem, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId,
                    quantity,
                    extras: Object.keys(extras).length > 0 ? extras : undefined,
                    appliedOfferId,
                    skipStockCheck: false
                })
            });

            if (!response.ok) {
                throw new Error('Failed to update cart item');
            }

            const data = await response.json();
            this.cart = data.cart;
            updateCartCount(getCartItemCount(this.cart));

            // Dispatch cart-updated event for product details page to refresh stock
            setTimeout(() => {
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
            }, 50);

        } catch (error) {
            console.error('Error updating cart item:', error);
        }
    }

    private async removeCartItem(productId: string, extras: any, appliedOfferId?: string): Promise<void> {
        try {
            const cartId = getCartId();
            if (!cartId) return;

            const response = await fetch(CART_API.removeItem, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId,
                    extras: Object.keys(extras).length > 0 ? extras : undefined,
                    appliedOfferId
                })
            });

            if (!response.ok) {
                throw new Error('Failed to remove cart item');
            }

            const data = await response.json();
            this.cart = data.cart;
            updateCartCount(getCartItemCount(this.cart));

            // Dispatch cart-updated event for product details page to refresh stock
            setTimeout(() => {
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
            }, 50);

        } catch (error) {
            console.error('Error removing cart item:', error);
            throw error;
        }
    }

    private showSuccessMessage(button: HTMLElement, message: string, originalHtml?: string | null): void {
        // Use provided originalHtml or get current HTML as fallback
        const htmlToRestore = originalHtml || button.innerHTML;
        button.innerHTML = message;
        // Removed green background flash - checkout message is now green instead
        
        setTimeout(() => {
            if (htmlToRestore) {
                button.innerHTML = htmlToRestore;
            }
            // Clear state attributes after message timeout
            clearState(button);
            const productContainer = button.closest('[data-product-container]') as HTMLElement;
            if (productContainer) {
                clearState(productContainer);
            }
        }, 2000);
    }

    private showErrorMessage(button: HTMLElement, message: string, originalHtml?: string | null): void {
        // Use provided originalHtml or get current HTML as fallback
        const htmlToRestore = originalHtml || button.innerHTML;
        button.innerHTML = message;
        button.classList.add('bg-red-600');
        
        setTimeout(() => {
            if (htmlToRestore) {
                button.innerHTML = htmlToRestore;
            }
            button.classList.remove('bg-red-600');
            // Clear state attributes after message timeout
            clearState(button);
            const productContainer = button.closest('[data-product-container]') as HTMLElement;
            if (productContainer) {
                clearState(productContainer);
            }
        }, 2000);
    }

    private showCheckoutMessage(productContainer: HTMLElement | null): void {
        if (!productContainer) return;
        
        const checkoutMessage = productContainer.querySelector('[data-checkout-message]') as HTMLElement;
        if (!checkoutMessage) return;
        
        // Show the checkout message
        checkoutMessage.classList.remove('hidden');
        
        // Ensure any checkout button/link navigates to cart page
        // Handle legacy drawer buttons by converting them to cart links
        const checkoutButton = checkoutMessage.querySelector('[data-open-cart-drawer]') as HTMLElement;
        if (checkoutButton) {
            // Convert old drawer button to link that navigates to cart page
            checkoutButton.removeAttribute('data-open-cart-drawer');
            if (checkoutButton.tagName === 'BUTTON') {
                checkoutButton.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    window.location.href = '/cart';
                });
            }
        }
        
        // Hide it after 5 seconds
        setTimeout(() => {
            checkoutMessage.classList.add('hidden');
        }, 5000);
    }

    // Universal Add to Cart Handler (for minimal attribute buttons)
    private async handleUniversalAddToCart(event: Event): Promise<void> {
        if (this.loading) return;

        event.preventDefault();
        event.stopPropagation();

        const button = event.currentTarget as HTMLElement;
        // Hard-stop if button is disabled (eg: out of stock UI)
        const isDisabled =
            button.hasAttribute('disabled') ||
            button.getAttribute('aria-disabled') === 'true' ||
            button.getAttribute('data-stock-disabled') === 'true' ||
            ((button as any).disabled === true);
        if (isDisabled) return;

        const wasInitiallyDisabled = button.hasAttribute('disabled');
        const productId = button.getAttribute('data-product-id');
        const productSlug = button.getAttribute('data-product-slug');
        
        // Need either product ID or slug
        if (!productId && !productSlug) {
            console.error('Product ID or slug not found');
            return;
        }

        // If only slug is provided, fetch product ID
        let finalProductId = productId;
        if (!finalProductId && productSlug) {
            finalProductId = await this.getProductIdBySlug(productSlug);
            if (!finalProductId) {
                console.error('Failed to fetch product ID from slug');
                this.showUniversalError(button);
                return;
            }
        }

        // Get quantity (default to 1)
        const quantity = parseInt(button.getAttribute('data-quantity') || '1') || 1;

        // Store original state and content
        const originalState = button.getAttribute('data-state') || '';
        const originalContent = button.innerHTML;
        
        // Set loading state
        this.setUniversalLoadingState(button);

        try {
            let cartId = getCartId();
            
            // Create cart if it doesn't exist
            if (!cartId) {
                cartId = await this.createCart();
                if (!cartId) {
                    throw new Error('Failed to create cart');
                }
            }

            // Add item to cart
            const response = await fetch(CART_API.addItem, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId: finalProductId,
                    quantity,
                    extras: {}
                })
            });

            try {
                const trackerId = globalThis.getTrackerId();
                const analyticsManager = globalThis.getAnalyticsManager();
                analyticsManager.core.pushEvents([
                    {
                        type: 'add_to_cart',
                        payload: {
                            productId,
                            trackerId: trackerId || undefined
                        }
                    }
                ]);
            } catch (e) {
                console.error('Error pushing add to cart event:', e);
            }

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                if (errorData?.error === 'store_temporarily_closed') {
                    window.location.reload();
                    return;
                }
                throw new Error('Failed to add item to cart');
            }

            const data = await response.json();
            this.cart = data.cart;
            updateCartCount(getCartItemCount(this.cart));

            // Dispatch cart-updated event for product details page to refresh stock
            setTimeout(() => {
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
            }, 50);

            // Show success state
            this.setUniversalSuccessState(button);
            
            // Restore after delay
            setTimeout(() => {
                this.restoreUniversalButton(button, originalState, originalContent);
            }, 2000);

        } catch (error) {
            console.error('Error adding to cart:', error);
            this.setUniversalFailedState(button);
            setTimeout(() => {
                this.restoreUniversalButton(button, originalState, originalContent);
            }, 2000);
        } finally {
            this.loading = false;
            // Don't accidentally re-enable buttons that were disabled before this handler ran
            if (wasInitiallyDisabled) {
                button.setAttribute('disabled', 'true');
            }
        }
    }

    private async getProductIdBySlug(slug: string): Promise<string | null> {
        try {
            // Try to get product ID from the current page context (if on product details page)
            const productIdFromPage = document.querySelector('[data-product-id]')?.getAttribute('data-product-id');
            if (productIdFromPage) {
                return productIdFromPage;
            }

            // Otherwise, we need to fetch from API
            // For now, we'll use a simple approach: try to find product link and extract ID
            // Or we can make an API call if there's an endpoint
            // Since we don't have a direct API, we'll return null and let the user know
            // In a real scenario, you'd want to add an API endpoint like /store/products/by-slug?slug=xxx
            console.warn('Product ID fetch by slug not implemented. Please provide data-product-id attribute.');
            return null;
        } catch (error) {
            console.error('Error fetching product ID by slug:', error);
            return null;
        }
    }

    private setUniversalLoadingState(button: HTMLElement): void {
        button.setAttribute('data-state', 'loading');
        button.setAttribute('data-loading', 'true');
        button.setAttribute('disabled', 'true');
        // Optionally add a loading icon
        const icon = button.querySelector('i');
        if (icon) {
            icon.className = 'fas fa-spinner fa-spin';
        }
    }

    private setUniversalSuccessState(button: HTMLElement): void {
        button.setAttribute('data-state', 'success');
        button.setAttribute('data-success', 'true');
        button.removeAttribute('data-loading');
        button.removeAttribute('data-failed');
        const icon = button.querySelector('i');
        if (icon) {
            icon.className = 'fas fa-check';
        }
    }

    private setUniversalFailedState(button: HTMLElement): void {
        button.setAttribute('data-state', 'failed');
        button.setAttribute('data-failed', 'true');
        button.removeAttribute('data-loading');
        button.removeAttribute('data-success');
        const icon = button.querySelector('i');
        if (icon) {
            icon.className = 'fas fa-times';
        }
    }

    private showUniversalError(button: HTMLElement): void {
        this.setUniversalFailedState(button);
        setTimeout(() => {
            this.restoreUniversalButton(button, '', button.innerHTML);
        }, 2000);
    }

    private restoreUniversalButton(button: HTMLElement, originalState: string, originalContent: string): void {
        if (originalState) {
            button.setAttribute('data-state', originalState);
        } else {
            button.removeAttribute('data-state');
        }
        button.innerHTML = originalContent;
        button.removeAttribute('data-loading');
        button.removeAttribute('data-success');
        button.removeAttribute('data-failed');
        // Only re-enable if it wasn't disabled beforehand (eg: out of stock)
        const shouldStayDisabled =
            button.getAttribute('data-stock-disabled') === 'true' ||
            button.getAttribute('aria-disabled') === 'true';
        if (!shouldStayDisabled) {
            button.removeAttribute('disabled');
        } else {
            button.setAttribute('disabled', 'true');
        }
    }
}

// Initialize cart functionality
export function initCart(): void {
    new CartManager();
}

// Cart Page Manager - Handles cart page specific functionality
let cartPageDocumentListenersBound = false;

export class CartPageManager {
    private cart: any = null;
    private loading: boolean = false;
    private cartItemsContainer: HTMLElement | null = null;
    private orderSummary: HTMLElement | null = null;
    private cartPage: HTMLElement | null = null;
    private itemTemplate: HTMLTemplateElement | null = null;
    private comboTemplate: HTMLTemplateElement | null = null;
    private comboLineTemplate: HTMLTemplateElement | null = null;
    private itemOfferTemplate: HTMLTemplateElement | null = null;
    private itemOfferProductTemplate: HTMLTemplateElement | null = null;
    private siteId: string | null = null;
    private loadingSection: HTMLElement | null = null;
    private editingItemContainer: HTMLElement | null = null;
    /** Last applied coupon code (session hint until cart refresh returns `cart.coupons`). */
    private appliedCouponCode: string = '';

    constructor() {
        this.init();
    }

    private init(): void {
        // Check if we're on the cart page
        this.cartPage = document.querySelector('[data-cart-page]');
        if (!this.cartPage) {
            return; // Not on cart page
        }

        this.cartItemsContainer = document.querySelector('[data-cart-items-container]');
        this.orderSummary = document.querySelector('[data-order-summary]');
        this.itemTemplate = document.getElementById('cartItemTemplate') as HTMLTemplateElement;
        this.comboTemplate = document.getElementById('cartComboTemplate') as HTMLTemplateElement;
        this.comboLineTemplate = document.getElementById('cartComboLineTemplate') as HTMLTemplateElement;
        this.itemOfferTemplate = document.getElementById('cartItemOfferTemplate') as HTMLTemplateElement;
        this.itemOfferProductTemplate = document.getElementById('cartItemOfferProductTemplate') as HTMLTemplateElement;
        this.loadingSection = document.querySelector('[data-cart-loading]') as HTMLElement;

        // Attach event listeners using event delegation
        this.cartPage.addEventListener('click', (e) => this.handleClick(e));
        this.cartPage.addEventListener('change', (e) => this.handleChange(e));
        this.cartPage.addEventListener('input', (e) => this.handleInput(e));
        
        // Listen for cart drawer opened event to reload cart
        this.cartPage.addEventListener('cart-drawer-opened', () => {
            this.loadCart();
        });

        if (!cartPageDocumentListenersBound) {
            cartPageDocumentListenersBound = true;
            document.addEventListener('cart-updated', () => {
                this.loadCart();
            });
        }

        // Show loading state initially (hide cart content and empty state)
        this.showLoading();

        // Load cart on initialization
        this.loadCart();
    }

    private async loadCart(): Promise<void> {
        try {
            const cartId = getCartId();
            if (!cartId) {
                // No cart ID, show empty state
                this.hideLoading();
                this.showEmptyCart();
                return;
            }

            const response = await fetch(`${CART_API.get}?cartId=${cartId}&noDeliveryFee=true`);
            if (response.ok) {
                const data = await response.json();
                this.cart = data.cart;
                // Extract siteId from cart response (API derives it from base URL)
                if (this.cart && this.cart.siteId) {
                    this.siteId = this.cart.siteId;
                }
                this.hideLoading();
                this.renderCart();
                updateCartCount(getCartItemCount(this.cart));
            } else {
                // Cart not found or error, show empty state
                this.hideLoading();
                if (!this.hasRenderedItems()) {
                    this.showEmptyCart();
                }
            }
        } catch (error) {
            console.error('Error loading cart:', error);
            // Error loading cart, show empty state
            this.hideLoading();
            if (!this.hasRenderedItems()) {
                this.showEmptyCart();
            }
        }
    }

    private hasRenderedItems(): boolean {
        // Check if there are any cart items already rendered on the page
        const items = this.cartItemsContainer?.querySelectorAll('[data-cart-item]');
        return items ? items.length > 0 : false;
    }

    private renderCart(): void {
        // Ensure loading is hidden
        this.hideLoading();

        if (!this.cart || !this.cart.items || this.cart.items.length === 0) {
            this.showEmptyCart();
            return;
        }

        // Find sections using data attributes
        const cartContent = this.cartPage?.querySelector('[data-cart-content]') as HTMLElement | null;
        const emptyState = this.cartPage?.querySelector('[data-empty-cart]') as HTMLElement | null;
        const cartFooter = this.cartPage?.querySelector('[data-cart-footer]') as HTMLElement | null;
        
        // Show cart content
        if (cartContent) {
            cartContent.style.display = 'block';
        }

        // Show footer when cart has items
        if (cartFooter) {
            cartFooter.classList.remove('hidden');
        }

        // Hide empty state
        if (emptyState) {
            emptyState.style.display = 'none';
        }

        // Check if we need to render items dynamically or if they're already server-rendered
        if (!this.hasRenderedItems() && this.cart.items.length > 0) {
            // Render items dynamically using template
            this.renderCartItems();
        }

        // Update order summary and item prices
        this.updateOrderSummary();

        // Ensure checkout buttons reflect current cart validity (e.g. zero-quantity items)
        this.updateCheckoutButtonsState();
    }

    private buildLineAlertMessage(item: any): string {
        const messages: string[] = [];
        const lineQty = Math.max(0, Number(item?.quantity) || 0);
        const lineAlerts = Array.isArray(item?.lineAlerts)
            ? item.lineAlerts
                  .filter((msg: unknown) => typeof msg === 'string' && msg.trim())
                  .map((msg: string) => msg.trim())
            : [];
        const hasComboUnavailability = lineAlerts.some(
            (msg) => /combo/i.test(msg) && /(sold out|out of stock)/i.test(msg),
        );
        if (item?.qtyMismatch === true && lineQty > 0) {
            const maxQty = Number(item?.qtyMismatchMaxQty);
            const maxQtyText = Number.isFinite(maxQty) ? `${Math.max(0, maxQty)}` : '';
            if (!maxQtyText) {
                messages.push('Stock changed. Some items are no longer available in the requested quantity.');
            } else if (maxQtyText === '0') {
                if (!hasComboUnavailability) messages.push('Out of stock.');
            } else {
                messages.push(`Stock changed only ${maxQtyText} available. Please reduce quantity.`);
            }
        }

        lineAlerts.forEach((msg: string) => messages.push(msg));
        if (isUnavailableCatalogLine(item) && !messages.some((m) => m.includes('no longer available'))) {
            messages.push('This item is no longer available.');
        }
        return messages.join(' ');
    }

    private updateOrderSummary(): void {
        if (!this.cart || !this.orderSummary) return;

        const subtotal = Number(this.cart.subtotal) || 0;
        const totalTax = Number(this.cart.totalTax) || 0;
        const deliveryFee = Number(this.cart.deliveryFee) || 0;
        const handlingFee = Number(this.cart.handlingFee) || 0;
        const rawDiscount = Number((this.cart as { discount?: number }).discount ?? 0);
        const hasDiscount = rawDiscount > 0.001;
        const total = Number(this.cart.total ?? this.cart.totalWithTax) || 0;

        const subtotalEl = this.orderSummary.querySelector('[data-subtotal]') as HTMLElement | null;
        const taxEl = this.orderSummary.querySelector('[data-tax]');
        const deliveryFeeEl = this.orderSummary.querySelector('[data-delivery-fee]');
        const shippingTextEl = this.orderSummary.querySelector('[data-shipping-text]');
        const totalEl = this.orderSummary.querySelector('[data-total]');

        if (subtotalEl) subtotalEl.textContent = formatRupee(subtotal);
        if (taxEl) taxEl.textContent = formatRupee(totalTax);

        const handlingFeeRow = this.orderSummary.querySelector('[data-handling-fee-row]') as HTMLElement | null;
        const handlingFeeEl = this.orderSummary.querySelector('[data-handling-fee]') as HTMLElement | null;
        if (handlingFeeRow && handlingFeeEl) {
            if (handlingFee > 0) {
                handlingFeeRow.classList.remove('hidden');
                handlingFeeEl.textContent = formatRupee(handlingFee);

                const notes = this.cart.handlingFeeNotes as Array<{
                    name: string;
                    amount: number;
                    note: string;
                }>;
                const tipList = handlingFeeRow.querySelector('[data-handling-fee-tip-list]') as HTMLElement;
                const tipQ = handlingFeeRow.querySelector('[data-handling-fee-tip-q]') as HTMLElement;
                const itemTemplate = handlingFeeRow.querySelector(
                    '[data-handling-fee-tip-item-template]',
                ) as HTMLTemplateElement;

                tipList.replaceChildren();
                for (const entry of notes) {
                    const row = itemTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
                    (row.querySelector('[data-handling-fee-tip-item-name]') as HTMLElement).textContent =
                        entry.name;
                    const noteEl = row.querySelector('[data-handling-fee-tip-item-note]') as HTMLElement;
                    if (entry.note) {
                        noteEl.textContent = entry.note;
                        noteEl.classList.remove('hidden');
                    }
                    (row.querySelector('[data-handling-fee-tip-item-amount]') as HTMLElement).textContent =
                        formatRupee(entry.amount);
                    tipList.appendChild(row);
                }
                tipQ.classList.remove('hidden');
            } else {
                handlingFeeRow.classList.add('hidden');
            }
        }

        const discountRow = this.orderSummary.querySelector('[data-cart-discount-row]') as HTMLElement | null;
        const discountEl = this.orderSummary.querySelector('[data-cart-discount]') as HTMLElement | null;
        if (discountRow && discountEl) {
            if (hasDiscount) {
                discountRow.classList.remove('hidden');
                discountEl.textContent = `−${formatRupee(rawDiscount)}`;
            } else {
                discountRow.classList.add('hidden');
                discountEl.textContent = formatRupee(0);
            }
        }

        const rawSavings = Number((this.cart as { savings?: number }).savings ?? 0);
        const hasSavings = Number.isFinite(rawSavings) && rawSavings > 0.001;
        const savingsBanner = this.orderSummary.querySelector('[data-cart-savings-banner]') as HTMLElement | null;
        const savingsEl = this.orderSummary.querySelector('[data-cart-savings]') as HTMLElement | null;
        if (savingsBanner && savingsEl) {
            if (hasSavings) {
                savingsEl.textContent = formatRupee(rawSavings);
                savingsBanner.classList.remove('hidden');
            } else {
                savingsBanner.classList.add('hidden');
            }
        }

        if (deliveryFeeEl || shippingTextEl) {
            const shippingEl = shippingTextEl || deliveryFeeEl;
            if (shippingEl) {
                if (deliveryFee > 0) {
                    shippingEl.textContent = formatRupee(deliveryFee);
                } else {
                    shippingEl.textContent = '(Calculated at checkout)';
                }
                shippingEl.classList.remove('text-green-600');
                shippingEl.classList.add('text-black');
            }
        }
        
        // Update all totals on the cart page (sidebar + sticky mobile footer)
        if (this.cartPage) {
            const allTotalEls = this.cartPage.querySelectorAll('[data-total]');
            allTotalEls.forEach((el) => {
                el.textContent = formatRupee(total);
            });
        } else if (totalEl) {
            totalEl.textContent = formatRupee(total);
        }

        // Update item quantities, prices, and increase button states
        const usedRows = new Set<HTMLElement>();
        const refreshedCombos = new Set<string>();
        this.cart.items.forEach((item: any) => {
            if (item.appliedOfferId) {
                if (refreshedCombos.has(item.appliedOfferId)) return;
                refreshedCombos.add(item.appliedOfferId);
                const card = this.cartItemsContainer?.querySelector(
                    `[data-combo-card][data-applied-offer-id="${item.appliedOfferId}"]`,
                ) as HTMLElement | null;
                if (card) this.refreshComboCard(card, item.appliedOfferId);
                return;
            }
            const itemElement = this.plainCartRow(item, usedRows);
            if (itemElement) {
                // Sync quantity UI with latest cart data
                const rawQty = Number(item.quantity);
                const safeQty = Number.isFinite(rawQty) && rawQty >= 0 ? rawQty : 1;
                const quantityValue = safeQty.toString();
                this.syncCartItemQuantityUI(itemElement, quantityValue);

                const priceEl = itemElement.querySelector('[data-item-price]');
                if (priceEl) {
                    priceEl.textContent = formatRupee(getCartItemLineTotal(item));
                }

                const lineTotal = getCartItemLineTotal(item);
                const compareAtLine = getCatalogCompareAtLineTotal(item);
                const originalPriceEl = itemElement.querySelector('[data-item-original-price]') as HTMLElement | null;
                if (originalPriceEl) {
                    if (compareAtLine != null && compareAtLine > lineTotal + 0.001) {
                        originalPriceEl.textContent = formatRupee(compareAtLine);
                        originalPriceEl.classList.remove('hidden');
                    } else {
                        originalPriceEl.classList.add('hidden');
                    }
                }
                
                // Update increase button state based on available stock
                this.updateIncreaseButtonState(itemElement, item);

                // Re-apply qty mismatch warning after refresh
                const mismatchEl = itemElement.querySelector('[data-stock-mismatch-message]') as HTMLElement | null;
                if (mismatchEl) {
                    const lineMessage = this.buildLineAlertMessage(item);
                    if (lineMessage) {
                        mismatchEl.textContent = lineMessage;
                        mismatchEl.classList.remove('hidden');
                    } else {
                        mismatchEl.classList.add('hidden');
                    }
                }
            }
        });

        // Update cart item count in header
        const itemCountEl = this.cartPage?.querySelector('[data-cart-item-count]');
        if (itemCountEl && this.cart.items) {
            const totalItems = this.cart.items.reduce((sum: number, item: any) => {
                const rawQty = Number(item.quantity);
                const safeQty = Number.isFinite(rawQty) && rawQty >= 0 ? rawQty : 1;
                return sum + safeQty;
            }, 0);
            itemCountEl.textContent = `${totalItems} item(s)`;
        }

        // Update free shipping message if it exists
        this.updateFreeShippingMessage();
        this.updateExpectedDelivery();

        this.syncCouponAppliedUI();
    }

    /** Disable checkout when any cart line has quantity 0, enable otherwise. */
    private updateCheckoutButtonsState(): void {
        if (!this.cartPage || !this.cart || !Array.isArray(this.cart.items)) return;
        const hasZeroQty = this.cart.items.some((item: any) => {
            const rawQty = Number(item.quantity);
            return Number.isFinite(rawQty) && rawQty === 0;
        });
        const hasQtyMismatch = this.cart.items.some((item: any) => {
            const q = Math.max(0, Number(item?.quantity) || 0);
            return q > 0 && item?.qtyMismatch === true;
        });
        const hasDeletedProduct = this.cart.items.some((item: any) => isUnavailableCatalogLine(item));

        // Toggle cart-level qty mismatch warning card (below title)
        const mismatchBanner = this.cartPage.querySelector('[data-cart-qty-mismatch-banner]') as HTMLElement | null;
        if (mismatchBanner) {
            if (hasQtyMismatch) mismatchBanner.classList.remove('hidden');
            else mismatchBanner.classList.add('hidden');
        }

        // Toggle checkout buttons
        const checkoutButtons = this.cartPage.querySelectorAll('[data-checkout-button]');
        checkoutButtons.forEach((btn) => {
            const button = btn as HTMLButtonElement;
            if (hasZeroQty || hasQtyMismatch || hasDeletedProduct) {
                button.setAttribute('disabled', 'true');
                button.classList.add('cursor-not-allowed');
            } else {
                button.removeAttribute('disabled');
                button.classList.remove('cursor-not-allowed');
            }
        });

        // Note: we no longer show cart-level banners based on checkout error query params.
    }

    private updateFreeShippingMessage(): void {
        const messageEl = this.cartPage?.querySelector('[data-free-shipping-message]') as HTMLElement | null;
        if (!messageEl) return;

        const remaining = Number((this.cart as { amountToFreeDelivery?: number } | null)?.amountToFreeDelivery ?? 0);
        const threshold = Number((this.cart as { freeDeliveryMinOrderValue?: number } | null)?.freeDeliveryMinOrderValue ?? 0);
        const hasOffer = !!this.cart && Number.isFinite(threshold) && threshold > 0;
        const safeRemaining = hasOffer && Number.isFinite(remaining) && remaining > 0 ? remaining : 0;
        const isEligible = hasOffer && safeRemaining <= 0;

        this.orderSummary?.querySelector('[data-shipping-text]')?.classList.toggle('hidden', isEligible);
        this.orderSummary?.querySelector('[data-shipping-free]')?.classList.toggle('hidden', !isEligible);

        if (!hasOffer) {
            messageEl.classList.add('hidden');
            return;
        }

        const progressEl = messageEl.querySelector('[data-free-shipping-progress]') as HTMLElement | null;
        if (progressEl) {
            progressEl.style.width = `${Math.min(100, (threshold - safeRemaining) / threshold * 100)}%`;
        }

        const remainingEl = messageEl.querySelector('[data-remaining-amount]');
        if (remainingEl) remainingEl.textContent = formatRupee(safeRemaining);

        messageEl.querySelector('[data-free-shipping-remaining]')?.classList.toggle('hidden', isEligible);
        messageEl.querySelector('[data-free-shipping-eligible]')?.classList.toggle('hidden', !isEligible);
        messageEl.classList.remove('hidden');
    }

    private updateExpectedDelivery(): void {
        const box = this.cartPage?.querySelector('[data-expected-delivery]') as HTMLElement | null;
        if (!box) return;

        const expected = this.cart?.expectedDelivery;
        const nextDispatchTime = expected?.nextDispatchTime;
        if (!expected?.shouldTimerRun || !nextDispatchTime) {
            box.classList.add('hidden');
            return;
        }

        const timer = box.querySelector('countdown-timer');
        if (timer) {
            timer.setAttribute('end-date', new Date(nextDispatchTime).toISOString());
        }

        const messageEl = box.querySelector('[data-expected-delivery-message]');
        if (messageEl) {
            messageEl.textContent = expected.expectedDeliveryMessage || '';
        }

        box.classList.remove('hidden');
        box.style.display = '';
        box.removeAttribute('aria-hidden');
    }

    private showLoading(): void {
        // Hide cart content and empty state, show loading
        const cartContent = this.cartPage?.querySelector('[data-cart-content]') as HTMLElement | null;
        const emptyState = this.cartPage?.querySelector('[data-empty-cart]') as HTMLElement | null;
        
        if (cartContent) {
            cartContent.style.display = 'none';
        }
        if (emptyState) {
            emptyState.style.display = 'none';
        }
        if (this.loadingSection) {
            this.loadingSection.style.display = 'block';
        }
    }

    private hideLoading(): void {
        // Hide loading section
        if (this.loadingSection) {
            this.loadingSection.style.display = 'none';
        }
    }

    private showEmptyCart(): void {
        // Ensure loading is hidden
        this.hideLoading();

        // Find sections using data attributes
        const cartContent = this.cartPage?.querySelector('[data-cart-content]') as HTMLElement | null;
        const emptyState = this.cartPage?.querySelector('[data-empty-cart]') as HTMLElement | null;
        const cartFooter = this.cartPage?.querySelector('[data-cart-footer]') as HTMLElement | null;
        
        // Hide cart content
        if (cartContent) {
            cartContent.style.display = 'none';
        }

        // Hide footer when cart is empty
        if (cartFooter) {
            cartFooter.classList.add('hidden');
        }

        // Show empty state
        if (emptyState) {
            emptyState.style.display = 'block';
        }

        updateCartCount(0);
        this.appliedCouponCode = '';
    }

    private appendCouponDeliveryPayload(payload: Record<string, string>): void {
        if (!this.cart) return;
        const loc = this.cart.deliveryLocation as { pincode?: string; country?: string } | undefined;
        const pin = typeof loc?.pincode === 'string' ? loc.pincode.trim() : '';
        const country = typeof loc?.country === 'string' ? loc.country.trim() : '';
        if (pin) payload.pincode = pin;
        if (country) payload.country = country;
        const opt =
            typeof this.cart.selectedDeliveryOptionId === 'string'
                ? String(this.cart.selectedDeliveryOptionId).trim()
                : '';
        if (opt) payload.deliveryOptionId = opt;
    }

    private clearCartCouponApplyError(section?: Element | null): void {
        if (!this.cartPage) return;
        const roots = section ? [section] : [...this.cartPage.querySelectorAll('[data-coupon-section]')];
        for (const root of roots) {
            const el = root.querySelector('[data-coupon-error]') as HTMLElement | null;
            if (!el) continue;
            el.textContent = '';
            el.classList.add('hidden');
        }
    }

    private setCartCouponApplyError(section: Element | null | undefined, message: string): void {
        if (!this.cartPage) return;
        const sec =
            (section instanceof Element ? section : null) ??
            (this.cartPage.querySelector('[data-coupon-section]') as Element | null);
        if (!sec) return;
        const el = sec.querySelector('[data-coupon-error]') as HTMLElement | null;
        if (!el) return;
        el.textContent = message;
        el.classList.remove('hidden');
    }

    private syncCouponAppliedUI(): void {
        if (!this.cartPage || !this.cart) return;
        const sections = this.cartPage.querySelectorAll('[data-coupon-section]');
        if (!sections.length) return;

        const appliedCoupons = getAppliedCouponsFromCart(this.cart);
        const hasCoupon = appliedCoupons.length > 0;
        if (!hasCoupon) {
            this.appliedCouponCode = '';
        } else {
            const fromCart = getPrimaryAppliedCouponCode(this.cart);
            if (fromCart) this.appliedCouponCode = fromCart;
        }

        const primaryCoupon = appliedCoupons[appliedCoupons.length - 1];
        const discountDetail = primaryCoupon ? formatCouponDiscountDetail(primaryCoupon) : '';

        sections.forEach((section) => {
            const inputRow = section.querySelector('[data-coupon-input-row]') as HTMLElement | null;
            const appliedRow = section.querySelector('[data-coupon-applied-row]') as HTMLElement | null;
            const msgEl = section.querySelector('[data-coupon-applied-message]') as HTMLElement | null;
            const detailEl = section.querySelector('[data-coupon-applied-detail]') as HTMLElement | null;
            if (hasCoupon) {
                if (msgEl) {
                    msgEl.textContent =
                        appliedCoupons.length > 0
                            ? formatAppliedCouponMessage(appliedCoupons)
                            : this.appliedCouponCode
                              ? `${this.appliedCouponCode} is applied`
                              : 'Coupon applied';
                }
                if (detailEl) {
                    if (discountDetail) {
                        detailEl.textContent = discountDetail;
                        detailEl.classList.remove('hidden');
                    } else {
                        detailEl.textContent = '';
                        detailEl.classList.add('hidden');
                    }
                }
                inputRow?.classList.add('hidden');
                appliedRow?.classList.remove('hidden');
                this.clearCartCouponApplyError(section);
            } else {
                if (detailEl) {
                    detailEl.textContent = '';
                    detailEl.classList.add('hidden');
                }
                inputRow?.classList.remove('hidden');
                appliedRow?.classList.add('hidden');
            }
        });
    }

    private async handleCartCouponApply(): Promise<void> {
        if (!this.cartPage) return;
        const section = this.cartPage.querySelector('[data-coupon-section]') as HTMLElement | null;
        const input = section?.querySelector('[data-coupon-code-input]') as HTMLInputElement | null;
        const rawCode = String(input?.value ?? '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
        if (!rawCode) {
            this.setCartCouponApplyError(section, 'Please enter a coupon code.');
            return;
        }

        this.clearCartCouponApplyError(section);

        const cartId = getCartId() ?? (this.cart?._id != null ? String(this.cart._id) : '');
        if (!cartId) {
            this.setCartCouponApplyError(section, 'Cart not found.');
            return;
        }

        const buttons = this.cartPage.querySelectorAll('[data-coupon-apply-button]');
        const setApplyLoading = (loading: boolean): void => {
            buttons.forEach((b) => {
                const btn = b as HTMLButtonElement;
                const buttonText = btn.querySelector('[data-button-text]') as HTMLElement | null;
                const loadingText = btn.querySelector('[data-loading-text]') as HTMLElement | null;
                if (loading) {
                    setLoadingState(btn);
                    btn.disabled = true;
                    buttonText?.classList.add('hidden');
                    loadingText?.classList.remove('hidden');
                } else {
                    clearState(btn);
                    btn.disabled = false;
                    buttonText?.classList.remove('hidden');
                    loadingText?.classList.add('hidden');
                }
            });
        };

        setApplyLoading(true);

        try {
            const body: Record<string, string> = { code: rawCode, cartId };
            this.appendCouponDeliveryPayload(body);
            const res = await fetch(COUPON_API.apply, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(body),
            });
            const data = (await res.json().catch(() => ({}))) as {
                error?: string;
                cart?: { coupons?: AppliedCouponInfo[] };
                coupon?: { code?: string };
            };
            if (!res.ok) {
                this.setCartCouponApplyError(
                    section,
                    typeof data?.error === 'string' ? data.error : 'Could not apply coupon.'
                );
                return;
            }
            this.clearCartCouponApplyError(section);
            if (data?.cart && typeof data.cart === 'object') {
                this.cart = data.cart;
            }
            this.appliedCouponCode = getPrimaryAppliedCouponCode(
                data?.cart ?? this.cart,
                typeof data?.coupon?.code === 'string' && data.coupon.code.trim() ? data.coupon.code.trim() : rawCode
            );
            if (input) input.value = '';
            this.syncCouponAppliedUI();
            await this.loadCart();
        } catch (e) {
            console.error(e);
            this.setCartCouponApplyError(section, 'Could not apply coupon. Please try again.');
        } finally {
            setApplyLoading(false);
        }
    }

    private async handleCartCouponRemove(): Promise<void> {
        if (!this.cartPage) return;

        const cartId = getCartId() ?? (this.cart?._id != null ? String(this.cart._id) : '');
        if (!cartId) {
            window.alert('Cart not found.');
            return;
        }

        const code = normalizeCouponCode(getPrimaryAppliedCouponCode(this.cart, this.appliedCouponCode));
        if (!code) {
            window.alert('No coupon to remove.');
            return;
        }

        const removeButtons = this.cartPage.querySelectorAll('[data-coupon-remove-button]');
        removeButtons.forEach((b) => {
            (b as HTMLButtonElement).disabled = true;
        });

        try {
            const res = await fetch(COUPON_API.remove, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ cartId, code }),
            });
            const data = (await res.json().catch(() => ({}))) as { error?: string; cart?: unknown };
            if (!res.ok) {
                window.alert(typeof data?.error === 'string' ? data.error : 'Could not remove coupon.');
                return;
            }
            if (data?.cart && typeof data.cart === 'object') {
                this.cart = data.cart;
            }
            this.appliedCouponCode = '';
            this.syncCouponAppliedUI();
            await this.loadCart();
        } catch (e) {
            console.error(e);
            window.alert('Could not remove coupon. Please try again.');
        } finally {
            removeButtons.forEach((b) => {
                (b as HTMLButtonElement).disabled = false;
            });
        }
    }

    private handleCheckout(button: HTMLElement): void {
        // Validate that cart has items
        if (!this.cart || !this.cart.items || this.cart.items.length === 0) {
            alert('Your cart is empty. Please add items to your cart before proceeding to checkout.');
            return;
        }

        // Get button text and loading text elements
        const buttonText = button.querySelector('[data-button-text]') as HTMLElement;
        const loadingText = button.querySelector('[data-loading-text]') as HTMLElement;

        // Set loading state on button
        setLoadingState(button);
        button.setAttribute('disabled', 'true');
        
        // Show loading state, hide button text
        if (buttonText) buttonText.classList.add('hidden');
        if (loadingText) loadingText.classList.remove('hidden');

        // Navigate to checkout page
        window.location.href = '/checkout';
    }

    private plainCartRow(item: any, used: Set<HTMLElement>): HTMLElement | null {
        const rows = this.cartItemsContainer?.querySelectorAll('[data-cart-item]:not([data-combo-card])') ?? [];
        const productId = item.productId || item._id || '';
        const extrasKey = JSON.stringify(item.extras || {});
        for (const row of rows) {
            const element = row as HTMLElement;
            if (used.has(element)) continue;
            if (element.getAttribute('data-product-id') !== productId) continue;
            if (element.getAttribute('data-applied-offer-id')) continue;
            let extras = {};
            try {
                extras = JSON.parse((element.getAttribute('data-extras') || '{}').replace(/&quot;/g, '"'));
            } catch {
                extras = {};
            }
            if (JSON.stringify(extras) !== extrasKey) continue;
            used.add(element);
            return element;
        }
        return null;
    }

    private comboMembers(appliedOfferId: string): any[] {
        return (this.cart?.items || []).filter((entry: any) => entry?.appliedOfferId === appliedOfferId);
    }

    /** Combo cards ignore member product min-purchase qty. */
    private comboFloor(_members: any[]): number {
        return 1;
    }

    /** One card for every product in a combo. Returns false when the template is missing. */
    private appendComboCard(appliedOfferId: string): boolean {
        if (!this.comboTemplate || !this.comboLineTemplate || !this.cartItemsContainer) return false;
        const members = this.comboMembers(appliedOfferId);
        const first = members[0];
        if (!first) return false;

        const fragment = this.comboTemplate.content.cloneNode(true) as DocumentFragment;
        const card = fragment.querySelector('[data-combo-card]') as HTMLElement | null;
        if (!card) return false;

        const offer = (this.cart?.offersApplied || []).find((entry: any) => entry?.id === appliedOfferId);
        const name = String(offer?.name || first.offerLabel || 'Combo');
        const nameEl = card.querySelector('[data-combo-name]');
        if (nameEl) nameEl.textContent = name;

        const productId = first.productId || first._id || '';
        card.setAttribute('data-product-id', productId);
        card.setAttribute('data-applied-offer-id', appliedOfferId);
        card.setAttribute('data-extras', JSON.stringify(first.extras || {}).replace(/"/g, '&quot;'));
        card.querySelectorAll('[data-remove-cart-item]').forEach((button) => {
            button.setAttribute('data-product-id', productId);
        });

        const host = card.querySelector('[data-combo-lines]');
        for (const member of members) {
            if (host) host.appendChild(this.buildComboLine(member));
        }

        this.cartItemsContainer.appendChild(fragment);
        this.refreshComboCard(card, appliedOfferId);
        return true;
    }

    private buildComboLine(item: any): DocumentFragment {
        const fragment = this.comboLineTemplate!.content.cloneNode(true) as DocumentFragment;
        const row = fragment.querySelector('[data-combo-line]') as HTMLElement | null;
        const productName = item.name || 'Product';
        const nameEl = fragment.querySelector('[data-cart-item-name]') as HTMLAnchorElement | null;
        if (nameEl) {
            nameEl.textContent = productName;
            nameEl.title = productName;
            const slug = item.normalizedProduct?.slug || item.slug;
            if (slug && String(slug).trim()) {
                nameEl.href = `/products/${encodeURIComponent(String(slug).trim())}`;
            } else {
                nameEl.removeAttribute('href');
                nameEl.classList.add('pointer-events-none');
            }
        }

        const digitalBadge = fragment.querySelector('[data-cart-item-digital-badge]');
        if (digitalBadge) digitalBadge.classList.toggle('hidden', item.normalizedProduct?.isDigital !== true);

        const imageEl = fragment.querySelector('[data-cart-item-image]') as HTMLImageElement | null;
        const iconEl = fragment.querySelector('[data-cart-item-icon]');
        if (item.image && this.siteId) {
            const imageUrl = (window as any).__getAssetUrl(this.siteId, item.image);
            if (imageEl) {
                imageEl.src = imageUrl;
                imageEl.alt = productName;
                imageEl.classList.remove('hidden');
            }
            if (iconEl) iconEl.classList.add('hidden');
        }

        const extras = item.extras || {};
        const extrasEl = fragment.querySelector('[data-cart-item-extras]');
        if (extrasEl) {
            const extrasDisplay = [];
            if (extras.Size || extras.Option) extrasDisplay.push(`Size: ${extras.Size || extras.Option}`);
            if (extras.Color) extrasDisplay.push(`Color: ${extras.Color}`);
            extrasEl.textContent = extrasDisplay.join(', ');
        }

        const note = typeof extras.customisation === 'string' ? extras.customisation.trim() : '';
        const noteEl = fragment.querySelector('[data-customisation-note]');
        if (noteEl) {
            noteEl.textContent = note ? `Customization: "${note}"` : '';
            noteEl.classList.toggle('hidden', !note);
        }
        return fragment;
    }

    private refreshComboCard(card: HTMLElement, appliedOfferId: string): void {
        const offer = (this.cart?.offersApplied || []).find((entry: any) => entry?.id === appliedOfferId);
        const members = this.comboMembers(appliedOfferId);
        if (!offer || members.length === 0) return;

        const qty = members.reduce((min: number, item: any) => Math.min(min, Number(item.quantity) || 1), Number.POSITIVE_INFINITY);
        const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
        const includesTax = offer.comboPriceIncludesTax !== false;
        const comboTotal = Number(offer.comboPrice || 0) * safeQty;
        const basis = Number(offer.pricingBasis);
        const save = Number(offer.saveAmount);
        const pays = Number(offer.customerPays);

        const caption = card.querySelector('[data-combo-price-caption]');
        if (caption) caption.textContent = includesTax ? 'Combo price' : 'Before tax';
        const price = card.querySelector('[data-combo-price]');
        if (price) price.textContent = formatRupee(comboTotal);
        const compare = card.querySelector('[data-combo-compare]');
        if (compare) {
            if (Number.isFinite(basis) && basis > comboTotal + 0.001) {
                compare.textContent = formatRupee(basis);
                compare.classList.remove('hidden');
            } else {
                compare.classList.add('hidden');
            }
        }
        const saveEl = card.querySelector('[data-combo-save]');
        if (saveEl) {
            if (Number.isFinite(save) && save > 0.001) {
                saveEl.textContent = `Save ${formatRupee(save)}`;
                saveEl.classList.remove('hidden');
            } else {
                saveEl.classList.add('hidden');
            }
        }
        const paysEl = card.querySelector('[data-combo-pays]');
        if (paysEl) {
            if (!includesTax && Number.isFinite(pays)) {
                paysEl.textContent = `Pays ${formatRupee(pays)} incl. ${getTaxLabel()}`;
                paysEl.classList.remove('hidden');
            } else {
                paysEl.classList.add('hidden');
            }
        }

        const limit = card.querySelector('[data-combo-limit-message]');
        if (limit) {
            const text = typeof offer.quantityLimitMessage === 'string' ? offer.quantityLimitMessage.trim() : '';
            limit.textContent = text;
            limit.classList.toggle('hidden', !text);
        }

        const messages = [...new Set(members.map((item) => this.buildLineAlertMessage(item)).filter(Boolean))];
        const mismatch = card.querySelector('[data-stock-mismatch-message]');
        if (mismatch) {
            mismatch.textContent = messages.join(' ');
            mismatch.classList.toggle('hidden', messages.length === 0);
        }

        const productId = members[0].productId || members[0]._id || '';
        this.syncCartItemQuantityUI(card, String(safeQty), productId);
        this.updateComboQuantityState(card, members, offer, safeQty);
    }

    private updateComboQuantityState(card: HTMLElement, members: any[], offer: any, quantity: number): void {
        const allDigital = members.every((item) => item.normalizedProduct?.isDigital === true);
        card.querySelectorAll('[data-cart-qty-controls]').forEach((el) => {
            (el as HTMLElement).classList.toggle('hidden', allDigital);
        });

        const floor = this.comboFloor(members);
        card.querySelectorAll('[data-min-purchase-qty-message]').forEach((el) => {
            const textEl = el.querySelector('[data-min-purchase-qty-text]') || el;
            if (!allDigital && floor > 1) {
                textEl.textContent = `Minimum order quantity: ${floor}`;
                el.classList.remove('hidden');
            } else {
                el.classList.add('hidden');
            }
        });
        if (allDigital) return;

        const ceiling = Number(offer?.quantityCeiling);
        const hasCeiling = Number.isFinite(ceiling);
        card.querySelectorAll('[data-quantity-input]').forEach((el) => {
            const input = el as HTMLInputElement;
            input.min = String(floor);
            input.max = hasCeiling ? String(Math.max(floor, ceiling)) : '999';
        });
        card.querySelectorAll('[data-quantity-decrease]').forEach((button) => {
            if (quantity <= floor) {
                button.setAttribute('disabled', 'true');
                button.setAttribute('aria-disabled', 'true');
            } else {
                button.removeAttribute('disabled');
                button.removeAttribute('aria-disabled');
            }
        });
        card.querySelectorAll('[data-quantity-increase]').forEach((button) => {
            if (hasCeiling && quantity >= ceiling) {
                button.setAttribute('disabled', 'true');
                button.setAttribute('aria-disabled', 'true');
            } else {
                button.removeAttribute('disabled');
                button.removeAttribute('aria-disabled');
            }
        });
    }

    private renderCartItems(): void {
        if (!this.cart || !this.cart.items || !this.cartItemsContainer || !this.itemTemplate) {
            return;
        }

        // Clear existing items
        this.cartItemsContainer.innerHTML = '';

        // Render each item using the template. Combo members share one card.
        const renderedCombos = new Set<string>();
        this.cart.items.forEach((item: any) => {
            if (item.appliedOfferId) {
                if (renderedCombos.has(item.appliedOfferId)) return;
                renderedCombos.add(item.appliedOfferId);
                if (this.appendComboCard(item.appliedOfferId)) return;
            }
            const itemElement = this.itemTemplate!.content.cloneNode(true) as DocumentFragment;
            const itemContainer = itemElement.querySelector('[data-cart-item]') as HTMLElement;
            
            if (!itemContainer) return;

            // Set data attributes
            const productId = item.productId || item._id || '';
            const extras = item.extras || {};
            itemContainer.setAttribute('data-product-id', productId);
            itemContainer.setAttribute('data-extras', JSON.stringify(extras).replace(/"/g, '&quot;'));
            itemContainer.setAttribute('data-is-customisable', item.isCustomisable === true ? 'true' : 'false');
            if (item.appliedOfferId) {
                itemContainer.setAttribute('data-applied-offer-id', item.appliedOfferId);
            } else {
                itemContainer.removeAttribute('data-applied-offer-id');
            }

            // Offer label: shown on combo member lines only
            const offerLabelEl = itemElement.querySelector('[data-cart-item-offer-label]') as HTMLElement | null;
            if (offerLabelEl) {
                const offerLabel = this.appliedOfferLabel(item);
                offerLabelEl.textContent = offerLabel;
                offerLabelEl.classList.toggle('hidden', !offerLabel);
            }

            // Set product name and link
            const nameEl = itemElement.querySelector('[data-cart-item-name]') as HTMLAnchorElement | null;
            if (nameEl) {
                const productName = item.name || 'Product';
                nameEl.textContent = productName;
                nameEl.title = productName;
                const slug = item.normalizedProduct?.slug || item.slug;
                if (slug && String(slug).trim()) {
                    nameEl.href = `/products/${encodeURIComponent(String(slug).trim())}`;
                } else {
                    nameEl.removeAttribute('href');
                    nameEl.classList.add('pointer-events-none');
                }
            }

            const isDigital = item.normalizedProduct?.isDigital === true;
            const digitalBadge = itemElement.querySelector('[data-cart-item-digital-badge]');
            if (digitalBadge) {
                digitalBadge.classList.toggle('hidden', !isDigital);
            }

            // Set product image
            const imageEl = itemElement.querySelector('[data-cart-item-image]') as HTMLImageElement;
            const iconEl = itemElement.querySelector('[data-cart-item-icon]');
            // siteId comes from cart response (API derives it from base URL)
            if (item.image && this.siteId) {
                const imageUrl = (window as any).__getAssetUrl(this.siteId, item.image);
                if (imageEl) {
                    imageEl.src = imageUrl;
                    imageEl.alt = item.name || 'Product';
                    imageEl.classList.remove('hidden');
                }
                if (iconEl) iconEl.classList.add('hidden');
            } else {
                if (imageEl) imageEl.classList.add('hidden');
                if (iconEl) iconEl.classList.remove('hidden');
            }

            // Set extras (display inline with price)
            const extrasEl = itemElement.querySelector('[data-cart-item-extras]');
            const separatorEl = itemElement.querySelector('[data-cart-item-separator]');
            if (extrasEl) {
                const extrasDisplay = [];
                if (extras.Size || extras.Option) {
                    extrasDisplay.push(`Size: ${extras.Size || extras.Option}`);
                }
                if (extras.Color) {
                    extrasDisplay.push(`Color: ${extras.Color}`);
                }
                // Display as plain text inline
                const extrasText = extrasDisplay.join(', ') || '';
                extrasEl.textContent = extrasText;
                
                // Show/hide separator based on whether extras exist
                if (separatorEl) {
                    if (extrasText.trim()) {
                        separatorEl.classList.remove('hidden');
                    } else {
                        separatorEl.classList.add('hidden');
                    }
                }
            } else if (separatorEl) {
                // If no extras element, hide separator
                separatorEl.classList.add('hidden');
            }

            // Set quantity (allow zero when item is out of stock, fallback to 1 only when undefined/invalid)
            const rawQty = Number(item.quantity);
            const safeQty = Number.isFinite(rawQty) && rawQty >= 0 ? rawQty : 1;
            const quantityValue = safeQty.toString();
            this.syncCartItemQuantityUI(itemContainer, quantityValue, productId);

            // Set price (server line total from cart-v2)
            const lineTotal = getCartItemLineTotal(item);
            const priceEl = itemElement.querySelector('[data-item-price]');
            if (priceEl) {
                priceEl.textContent = formatRupee(lineTotal);
            }

            const compareAtLine = getCatalogCompareAtLineTotal(item);
            const originalPriceEl = itemElement.querySelector('[data-item-original-price]') as HTMLElement | null;
            if (originalPriceEl) {
                if (compareAtLine != null && compareAtLine > lineTotal + 0.001) {
                    originalPriceEl.textContent = formatRupee(compareAtLine);
                    originalPriceEl.classList.remove('hidden');
                } else {
                    originalPriceEl.classList.add('hidden');
                }
            }

            // Qty mismatch warning (API-provided boolean)
            const mismatchEl = itemElement.querySelector('[data-stock-mismatch-message]') as HTMLElement | null;
            if (mismatchEl) {
                const lineMessage = this.buildLineAlertMessage(item);
                if (lineMessage) {
                    mismatchEl.textContent = lineMessage;
                    mismatchEl.classList.remove('hidden');
                } else {
                    mismatchEl.classList.add('hidden');
                }
            }

            // Set remove button product ID
            itemContainer.querySelectorAll('[data-remove-cart-item]').forEach((removeBtn) => {
                removeBtn.setAttribute('data-product-id', productId);
            });

            // Show/hide customisation sections and populate note
            this.updateCustomisationUI(itemContainer, extras, item.isCustomisable === true);
            // Editing customisation re-adds the line, which would detach it from its combo
            if (item.appliedOfferId) {
                itemContainer.querySelectorAll('[data-edit-customisation]').forEach((btn) => btn.classList.add('hidden'));
            }

            // Update increase button state based on available stock
            this.updateIncreaseButtonState(itemContainer, item);

            // Append to container
            this.cartItemsContainer.appendChild(itemElement);

            // Combo offers available for this plain line (never for lines already in a combo)
            if (!item.appliedOfferId && item.id && productId) {
                void this.renderLineComboOffers(itemContainer, item);
            }
        });
    }

    /** "Offer applied: (Combo) Name" for a combo member line, empty for plain lines. */
    private appliedOfferLabel(item: any): string {
        if (!item?.appliedOfferId) return '';
        const row = (this.cart?.offersApplied || []).find((entry: any) => entry?.id === item.appliedOfferId);
        const name = String(row?.name || item.offerLabel || '').trim();
        if (!name) return '';
        const kind = row?.type === 'combo' ? '(Combo) ' : '';
        return `Offer applied: ${kind}${name}`;
    }

    /** Lines that leave the cart together when this line is removed. */
    private linesRemovedWith(item: any): any[] {
        if (!item?.appliedOfferId) return [item];
        return (this.cart?.items || []).filter((entry: any) => entry?.appliedOfferId === item.appliedOfferId);
    }

    private cartItemForElement(itemContainer: HTMLElement): any | null {
        const productId = itemContainer.getAttribute('data-product-id');
        const appliedOfferId = itemContainer.getAttribute('data-applied-offer-id') || '';
        const extrasKey = JSON.stringify(this.getItemExtrasFromElement(itemContainer) || {});
        return (this.cart?.items || []).find((entry: any) =>
            entry.productId === productId
            && (entry.appliedOfferId || '') === appliedOfferId
            && JSON.stringify(entry.extras || {}) === extrasKey) || null;
    }

    private confirmItemsFor(lines: any[]): ConfirmDialogItem[] {
        return lines.map((line) => {
            const extras = line.extras || {};
            const detail = [extras.Size || extras.Option, extras.Color].filter(Boolean).join(', ');
            return {
                name: String(line.name || 'Product'),
                detail: detail || undefined,
                imageUrl: line.image && this.siteId ? (window as any).__getAssetUrl(this.siteId, line.image) : null,
            };
        });
    }

    /** Ask before removing; a combo line lists every product that leaves with it. */
    private async confirmRemoval(item: any): Promise<boolean> {
        const lines = this.linesRemovedWith(item);
        if (item?.appliedOfferId && lines.length > 1) {
            const row = (this.cart?.offersApplied || []).find((entry: any) => entry?.id === item.appliedOfferId);
            const offerName = String(row?.name || item.offerLabel || 'this').trim();
            return confirmDialog({
                title: 'Remove combo?',
                message: `These products are part of the ${offerName} offer and will be removed together:`,
                items: this.confirmItemsFor(lines),
                confirmLabel: 'Remove',
            });
        }
        return confirmDialog({
            title: 'Remove item?',
            message: `${String(item?.name || 'This item')} will be removed from your cart.`,
            confirmLabel: 'Remove',
        });
    }

    /** Render one combo card per offer under a plain line, showing every product the shopper gets. */
    private async renderLineComboOffers(itemContainer: HTMLElement, item: any): Promise<void> {
        const host = itemContainer.querySelector('[data-cart-item-offers]') as HTMLElement | null;
        if (!host || !this.itemOfferTemplate || !this.itemOfferProductTemplate) return;
        let offers: ComboOfferDetail[];
        try {
            offers = await fetchComboOffers(String(item.productId));
        } catch {
            return;
        }
        if (!itemContainer.isConnected || offers.length === 0) return;

        host.innerHTML = '';
        for (const offer of offers) {
            const more = Math.max(0, offer.products.length - 1);
            const fragment = this.itemOfferTemplate.content.cloneNode(true) as DocumentFragment;
            const card = fragment.querySelector('[data-cart-item-offer]') as HTMLElement;

            const gradId = `comboOfferRibbonGrad-cart-${offer._id}`;
            card.querySelector('[data-combo-offer-ribbon-grad]')!.id = gradId;
            card.querySelector('[data-combo-offer-ribbon-path]')!.setAttribute('fill', `url(#${gradId})`);

            card.querySelector('[data-cart-item-offer-count]')!.textContent = String(offer.products.length);
            card.querySelector('[data-cart-item-offer-price]')!.textContent = offer.comboPriceLabel;

            if (offer.originalPriceLabel || offer.saveLabel) {
                const meta = card.querySelector('[data-cart-item-offer-meta]') as HTMLElement;
                meta.classList.remove('hidden');
                if (offer.originalPriceLabel) {
                    const originalEl = card.querySelector('[data-cart-item-offer-original]') as HTMLElement;
                    originalEl.textContent = offer.originalPriceLabel;
                    originalEl.classList.remove('hidden');
                }
                if (offer.saveLabel) {
                    const saveEl = card.querySelector('[data-cart-item-offer-save]') as HTMLElement;
                    saveEl.textContent = `Save ${offer.saveLabel}`;
                    saveEl.classList.remove('hidden');
                }
            }

            const endsAt = offer.showEndCountdown && offer.endsAt ? offer.endsAt : null;
            if (endsAt) {
                card.querySelectorAll('[data-combo-offer-countdown]').forEach((node) => {
                    (node as HTMLElement).classList.remove('hidden');
                });
                card.querySelectorAll('[data-cart-item-offer-countdown-timer]').forEach((node) => {
                    node.setAttribute('end-date', endsAt);
                });
            }

            const addLabel = more === 1 ? 'Add 1 more item to cart' : `Add ${more} more items to cart`;
            card.querySelectorAll('[data-cart-item-offer-add-label]').forEach((node) => {
                node.textContent = addLabel;
            });

            const wrapper = card.querySelector('[data-cart-item-offer-products-wrapper]')!;
            offer.products.forEach((product, index) => {
                const slideFrag = this.itemOfferProductTemplate!.content.cloneNode(true) as DocumentFragment;
                const slide = slideFrag.querySelector('.swiper-slide') as HTMLElement;

                (slide.querySelector('[data-cart-item-offer-product]') as HTMLElement).title = product.name;

                const img = slide.querySelector('[data-cart-item-offer-product-image]') as HTMLImageElement;
                const placeholder = slide.querySelector('[data-cart-item-offer-product-placeholder]') as HTMLElement;
                if (product.imageUrl) {
                    img.src = product.imageUrl;
                    img.alt = product.name;
                    img.classList.remove('hidden');
                    placeholder.classList.add('hidden');
                }

                if (product.productId === String(item.productId)) {
                    slide.querySelector('[data-cart-item-offer-product-prefix]')!.classList.remove('hidden');
                }
                slide.querySelector('[data-cart-item-offer-product-title]')!.textContent = product.name;

                if (product.compareAtLabel) {
                    const compare = slide.querySelector('[data-cart-item-offer-product-compare]') as HTMLElement;
                    compare.textContent = product.compareAtLabel;
                    compare.classList.remove('hidden');
                }
                slide.querySelector('[data-cart-item-offer-product-price]')!.textContent = product.priceLabel;

                if (index >= offer.products.length - 1) {
                    slide.querySelector('[data-cart-item-offer-product-plus]')!.remove();
                }

                wrapper.appendChild(slide);
            });

            if (offer.customerPaysLabel) {
                const pays = card.querySelector('[data-cart-item-offer-pays]') as HTMLElement;
                pays.textContent = offer.customerPaysLabel;
                pays.classList.remove('hidden');
            }

            const openModal = () => {
                openComboOfferModal({
                    offerId: offer._id,
                    productId: String(item.productId),
                    mode: 'cart',
                    cartItemId: String(item.id),
                    anchorExtras: item.extras || {},
                    onApplied: (cart) => {
                        this.cart = cart;
                        this.renderCartItems();
                        this.updateOrderSummary();
                        this.updateCheckoutButtonsState();
                        updateCartCount(getCartItemCount(cart));
                    },
                });
            };
            card.querySelectorAll('[data-cart-item-offer-add]').forEach((btn) => {
                btn.addEventListener('click', openModal);
            });

            host.appendChild(card);
        }
        host.classList.remove('hidden');
        this.initComboOfferProductCarousels(host);
    }

    private initComboOfferProductCarousels(root: ParentNode): void {
        const SwiperCtor = (window as unknown as { Swiper?: new (el: HTMLElement, opts: object) => unknown }).Swiper;
        if (!SwiperCtor) return;
        root.querySelectorAll('[data-combo-offer-products]').forEach((node) => {
            const el = node as HTMLElement;
            const box = el.closest('[data-combo-offer-products-box]')!;
            new SwiperCtor(el, {
                slidesPerView: 'auto',
                watchOverflow: true,
                navigation: {
                    nextEl: box.querySelector('[data-combo-offer-products-next]'),
                    prevEl: box.querySelector('[data-combo-offer-products-prev]'),
                },
            });
        });
    }

    private updateCustomisationUI(
        itemContainer: HTMLElement,
        extras: Record<string, unknown>,
        isCustomisable: boolean
    ): void {
        const customisationText = typeof extras.customisation === 'string' ? extras.customisation.trim() : '';
        const shouldShow = Boolean(customisationText) || isCustomisable;

        itemContainer.querySelectorAll('[data-customisation-section]').forEach((section) => {
            section.classList.toggle('!hidden', !shouldShow);
        });

        const noteEl = itemContainer.querySelector('[data-customisation-note]');
        if (noteEl) {
            noteEl.textContent = customisationText ? `"${customisationText}"` : '';
            if (customisationText) {
                noteEl.setAttribute('title', customisationText);
            } else {
                noteEl.removeAttribute('title');
            }
        }
    }

    private syncCartItemQuantityUI(
        itemContainer: HTMLElement,
        value: string,
        productId?: string
    ): void {
        itemContainer.querySelectorAll('[data-quantity-input]').forEach((el) => {
            const input = el as HTMLInputElement;
            input.value = value;
            if (productId) {
                input.setAttribute('data-product-id', productId);
            }
        });
        itemContainer.querySelectorAll('[data-quantity-display]').forEach((el) => {
            el.textContent = value;
        });
    }

    private forEachCartItemQuantityControl(
        itemContainer: HTMLElement,
        fn: (el: HTMLElement) => void
    ): void {
        itemContainer
            .querySelectorAll('[data-quantity-input], [data-quantity-increase], [data-quantity-decrease]')
            .forEach((el) => fn(el as HTMLElement));
    }

    private getMinPurchaseQty(product: any): number {
        if (product?.minPurchaseQtyEnabled === true && Number(product.minPurchaseQty) >= 1) {
            return Number(product.minPurchaseQty);
        }
        return 0;
    }

    private updateIncreaseButtonState(itemContainer: HTMLElement, item: any): void {
        if (itemContainer.hasAttribute('data-combo-card')) {
            const appliedOfferId = itemContainer.getAttribute('data-applied-offer-id') || '';
            if (appliedOfferId) this.refreshComboCard(itemContainer, appliedOfferId);
            return;
        }
        if (!item || !item.normalizedProduct || !this.cart) return;

        const isDigital = item.normalizedProduct.isDigital === true;
        itemContainer.querySelectorAll('[data-cart-qty-controls]').forEach((el) => {
            (el as HTMLElement).classList.toggle('!hidden', isDigital);
        });

        const minPurchaseQty = this.getMinPurchaseQty(item.normalizedProduct);
        const minQtyMessages = itemContainer.querySelectorAll('[data-min-purchase-qty-message]');
        minQtyMessages.forEach((el) => {
            const textEl = el.querySelector('[data-min-purchase-qty-text]') || el;
            if (!isDigital && minPurchaseQty >= 1) {
                textEl.textContent = `Minimum order quantity: ${minPurchaseQty}`;
                el.classList.remove('hidden');
            } else {
                el.classList.add('hidden');
            }
        });

        if (isDigital) return;

        const product = item.normalizedProduct;
        const productId = item.productId || item._id;
        const extras = item.extras || {};
        const increaseBtns = itemContainer.querySelectorAll('[data-quantity-increase]');
        const decreaseBtns = itemContainer.querySelectorAll('[data-quantity-decrease]');

        itemContainer.querySelectorAll('[data-quantity-input]').forEach((el) => {
            (el as HTMLInputElement).min = String(minPurchaseQty);
        });

        const rawQty = Number(item.quantity);
        const currentQty = Number.isFinite(rawQty) && rawQty >= 0 ? rawQty : 1;
        const atMinFloor = minPurchaseQty >= 1 && currentQty <= minPurchaseQty;
        decreaseBtns.forEach((btn) => {
            const decreaseBtn = btn as HTMLElement;
            if (atMinFloor) {
                decreaseBtn.setAttribute('disabled', 'true');
                decreaseBtn.setAttribute('aria-disabled', 'true');
            } else {
                decreaseBtn.removeAttribute('disabled');
                decreaseBtn.removeAttribute('aria-disabled');
            }
        });
        
        if (!increaseBtns.length) return;

        let availableStock = 0;

        // Calculate available stock
        if (product.productOptions && product.productOptions.length > 0) {
            let option;
            if (product.hasProductOptions && extras?.optionSlug) {
                option = product.productOptions.find((opt: any) => opt.slug === extras.optionSlug);
            } else {
                option = product.productOptions[0];
            }

            if (option) {
                const cartQuantity = this.cart.items
                    .filter((cartItem: any) => {
                        if (cartItem.productId !== productId) return false;
                        if (product.hasProductOptions) {
                            return cartItem.extras?.optionSlug === option.slug;
                        }
                        return true;
                    })
                    .reduce((total: number, cartItem: any) => total + (cartItem.quantity || 0), 0) || 0;
                availableStock = Math.max(0, (option.stock || 0) - cartQuantity);
            }
        } else {
            const cartQuantity = this.cart.items
                .filter((cartItem: any) => cartItem.productId === productId)
                .reduce((total: number, cartItem: any) => total + (cartItem.quantity || 0), 0) || 0;
            availableStock = Math.max(0, (product.stockCount || 0) - cartQuantity);
        }

        // Disable increase button if no stock available, enable if stock is available
        increaseBtns.forEach((btn) => {
            const increaseBtn = btn as HTMLElement;
            if (availableStock <= 0) {
                increaseBtn.setAttribute('disabled', 'true');
                increaseBtn.setAttribute('aria-disabled', 'true');
            } else {
                increaseBtn.removeAttribute('disabled');
                increaseBtn.removeAttribute('aria-disabled');
            }
        });
    }

    private handleClick(e: Event): void {
        const target = e.target as HTMLElement;
        const button = target.closest('button');

        if (!button) return;

        if (button.hasAttribute('data-quantity-increase')) {
            e.preventDefault();
            this.handleQuantityIncrease(button);
        } else if (button.hasAttribute('data-quantity-decrease')) {
            e.preventDefault();
            this.handleQuantityDecrease(button);
        } else if (button.hasAttribute('data-remove-cart-item')) {
            e.preventDefault();
            this.handleRemoveItem(button);
        } else if (button.hasAttribute('data-checkout-button')) {
            e.preventDefault();
            this.handleCheckout(button);
        } else if (button.hasAttribute('data-coupon-apply-button')) {
            e.preventDefault();
            void this.handleCartCouponApply();
        } else if (button.hasAttribute('data-coupon-remove-button')) {
            e.preventDefault();
            void this.handleCartCouponRemove();
        } else if (button.hasAttribute('data-edit-customisation')) {
            e.preventDefault();
            this.handleEditCustomisation(button);
        } else if (button.hasAttribute('data-save-edit-customisation')) {
            e.preventDefault();
            this.saveEditCustomisation(button);
        } else if (button.hasAttribute('data-cancel-edit-customisation')) {
            e.preventDefault();
            this.handleCancelEditCustomisation(button);
        }
    }

    private handleChange(e: Event): void {
        const target = e.target as HTMLInputElement;
        if (target.hasAttribute('data-quantity-input') && target.hasAttribute('data-product-id')) {
            this.handleQuantityChange(target);
        }
    }

    private handleInput(e: Event): void {
        const target = e.target as HTMLElement | null;
        if (!target) return;

        // Enable save only when customisation value actually changes from original.
        if (target instanceof HTMLTextAreaElement && target.hasAttribute('data-customisation-textarea')) {
            const editForm = target.closest('[data-customisation-edit-form]') as HTMLElement | null;
            const saveBtn = editForm?.querySelector('[data-save-edit-customisation]') as HTMLButtonElement | null;
            if (!saveBtn) return;

            const originalValue = (target.getAttribute('data-original-value') || '').trim();
            const currentValue = target.value.trim();

            if (currentValue !== originalValue) {
                saveBtn.removeAttribute('disabled');
            } else {
                saveBtn.setAttribute('disabled', 'true');
            }
        }
    }

    private async handleQuantityIncrease(button: HTMLElement): Promise<void> {
        if (this.loading) return;

        const itemContainer = button.closest('[data-cart-item]') as HTMLElement;
        if (!itemContainer) return;

        // If this line is already at 0 (out of stock), do not allow changing quantity via +
        const currentDisplay = itemContainer.querySelector('[data-quantity-display]') as HTMLElement | null;
        if (currentDisplay) {
            const currentQty = Number(currentDisplay.textContent);
            if (Number.isFinite(currentQty) && currentQty === 0) {
                return;
            }
        }

        // Try to find input first, then fall back to display span
        let input = itemContainer.querySelector('[data-quantity-input]') as HTMLInputElement;
        let displaySpan = itemContainer.querySelector('[data-quantity-display]') as HTMLElement;
        
        if (!input && !displaySpan) return;

        const currentValue = input 
            ? parseInt(input.value) || 0 
            : parseInt(displaySpan?.textContent || '0') || 0;
        const max = parseInt(input?.getAttribute('max') || '999');
        const newValue = Math.min(currentValue + 1, max);

        
        // Don't update UI here - wait for API success
        // Set loading state
        setLoadingState(button);
        setLoadingState(itemContainer);

        await this.updateCartItemFromElement(itemContainer, newValue, currentValue, false);
    }

    private async handleQuantityDecrease(button: HTMLElement): Promise<void> {
        if (this.loading) return;

        const itemContainer = button.closest('[data-cart-item]') as HTMLElement;
        if (!itemContainer) return;

        // Try to find input first, then fall back to display span
        let input = itemContainer.querySelector('[data-quantity-input]') as HTMLInputElement;
        let displaySpan = itemContainer.querySelector('[data-quantity-display]') as HTMLElement;
        
        if (!input && !displaySpan) return;
        const currentValue = input 
            ? parseInt(input.value) || 1 
            : parseInt(displaySpan?.textContent || '1') || 1;
        const min = parseInt(input?.getAttribute('min') || '0');
        const newValue = Math.max(currentValue - 1, min);
        if (newValue === currentValue) return;
        
        // Don't update UI here - wait for API success
        // Set loading state
        setLoadingState(button);
        setLoadingState(itemContainer);

        await this.updateCartItemFromElement(itemContainer, newValue, currentValue, true);
    }

    private async handleQuantityChange(input: HTMLInputElement): Promise<void> {
        if (this.loading) return;

        const itemContainer = input.closest('[data-cart-item]') as HTMLElement;
        if (!itemContainer) return;

        // Store original value for potential revert
        const displaySpan = itemContainer.querySelector('[data-quantity-display]') as HTMLElement;
        const originalValue = displaySpan 
            ? parseInt(displaySpan.textContent || '1') || 1
            : parseInt(input.value) || 1;

        const quantity = parseInt(input.value) || 0;
        const min = parseInt(input.getAttribute('min') || '0');
        const max = parseInt(input.getAttribute('max') || '999');

        const clampedQuantity = Math.max(min, Math.min(max, quantity));
        if (clampedQuantity === originalValue) {
            this.syncCartItemQuantityUI(itemContainer, originalValue.toString());
            return;
        }
        
        // Set loading state
        setLoadingState(input);
        setLoadingState(itemContainer);
        
        await this.updateCartItemFromElement(itemContainer, clampedQuantity, originalValue, false);
    }

    private async handleRemoveItem(button: HTMLElement): Promise<void> {
        if (this.loading) return;

        const itemContainer = button.closest('[data-cart-item]') as HTMLElement;
        if (!itemContainer) return;

        const item = this.cartItemForElement(itemContainer);
        const confirmed = await this.confirmRemoval(item ?? {
            name: itemContainer.querySelector('[data-cart-item-name]')?.textContent,
            appliedOfferId: itemContainer.getAttribute('data-applied-offer-id') || undefined,
        });
        if (!confirmed) return;

        button.setAttribute('disabled', 'true');
        
        // Set loading state
        setLoadingState(button);
        setLoadingState(itemContainer);

        try {
            const appliedOfferId = itemContainer.getAttribute('data-applied-offer-id');
            await this.removeCartItemFromElement(itemContainer);
            itemContainer.remove();
            // The server removes every line of a combo together; mirror that in the DOM.
            if (appliedOfferId) {
                this.cartItemsContainer?.querySelectorAll(`[data-cart-item][data-applied-offer-id="${appliedOfferId}"]`)
                    .forEach((node) => node.remove());
            }

            // Reload cart to update totals and state
            await this.loadCart();

            // Note: no URL error query param cleanup needed anymore.
        } catch (error) {
            console.error('Error removing item:', error);
            button.removeAttribute('disabled');
            // Set failed state on error
            setFailedState(button);
            setFailedState(itemContainer);
            // Clear after a delay
            setTimeout(() => {
                clearState(button);
                clearState(itemContainer);
            }, 2000);
        }
    }

    private getItemExtrasFromElement(element: HTMLElement): any {
        const extrasAttr = element.getAttribute('data-extras');
        if (extrasAttr) {
            try {
                return JSON.parse(extrasAttr.replace(/&quot;/g, '"'));
            } catch (e) {
                console.error('Error parsing extras:', e);
            }
        }
        return {};
    }

    private async updateCartItemFromElement(
        itemContainer: HTMLElement,
        quantity: number,
        originalQuantity?: number,
        isDecrease: boolean = false
    ): Promise<void> {
        const productId = itemContainer.getAttribute('data-product-id');
        if (!productId) return;

        const extras = this.getItemExtrasFromElement(itemContainer);
        
        const quantityInput = itemContainer.querySelector('[data-quantity-input]') as HTMLInputElement;
        const quantityDisplay = itemContainer.querySelector('[data-quantity-display]') as HTMLElement;

        // Store original quantity if not provided (fallback to current display value)
        const originalValue = originalQuantity !== undefined 
            ? originalQuantity 
            : (quantityDisplay 
                ? parseInt(quantityDisplay.textContent || '1') || 1
                : (quantityInput ? parseInt(quantityInput.value) || 1 : 1));

        if (quantity <= 0) {
            // Dropping to zero removes the line (and its combo partners) - ask first.
            const item = this.cartItemForElement(itemContainer);
            const confirmed = await this.confirmRemoval(item ?? {
                name: itemContainer.querySelector('[data-cart-item-name]')?.textContent,
                appliedOfferId: itemContainer.getAttribute('data-applied-offer-id') || undefined,
            });
            if (!confirmed) {
                this.syncCartItemQuantityUI(itemContainer, originalValue.toString());
                clearState(itemContainer);
                this.forEachCartItemQuantityControl(itemContainer, clearState);
                return;
            }
        }

        try {
            this.loading = true;
            const cartId = getCartId();
            if (!cartId) {
                clearState(itemContainer);
                this.forEachCartItemQuantityControl(itemContainer, clearState);
                return;
            }

            const response = await fetch(CART_API.updateItem, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId,
                    quantity,
                    extras: Object.keys(extras).length > 0 ? extras : undefined,
                    appliedOfferId: itemContainer.getAttribute('data-applied-offer-id') || undefined,
                    skipStockCheck: isDecrease ? true : false
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.message || errorData.error || 'Failed to update cart item';
                
                // Revert UI to original value
                this.syncCartItemQuantityUI(itemContainer, originalValue.toString());
                
                // If it's a stock error, disable the increase button
                if (errorData.error === 'Insufficient stock' || errorMessage.includes('stock')) {
                    itemContainer.querySelectorAll('[data-quantity-increase]').forEach((btn) => {
                        btn.setAttribute('disabled', 'true');
                        btn.setAttribute('aria-disabled', 'true');
                    });
                }
                
                throw new Error(errorMessage);
            }

            const data = await response.json();
            this.cart = data.cart;

            if (quantity <= 0) {
                const removedOfferId = itemContainer.getAttribute('data-applied-offer-id');
                itemContainer.remove();
                if (removedOfferId) {
                    // Server cascades the removal to the other combo lines; drop their rows too.
                    this.cartItemsContainer
                        ?.querySelectorAll(`[data-cart-item][data-applied-offer-id="${removedOfferId}"]`)
                        .forEach((row) => row.remove());
                }
                this.updateOrderSummary();
                this.updateCheckoutButtonsState();
                updateCartCount(getCartItemCount(this.cart));
                clearState(itemContainer);
                this.forEachCartItemQuantityControl(itemContainer, clearState);

                if (!this.cart?.items?.length) {
                    this.showEmptyCart();
                }

                setTimeout(() => {
                    document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
                }, 50);
                return;
            }
            
            // Update UI only after successful API response
            this.syncCartItemQuantityUI(itemContainer, quantity.toString());
            
            const currentItem = this.cart?.items?.find((item: any) => 
                item.productId === productId && 
                JSON.stringify(item.extras || {}) === JSON.stringify(extras || {})
            );

            if (currentItem) {
                this.updateIncreaseButtonState(itemContainer, currentItem);
            }
            
            this.updateOrderSummary();
            this.updateCheckoutButtonsState();
            updateCartCount(getCartItemCount(this.cart));

            // Dispatch cart-updated event for product details page to refresh stock
            setTimeout(() => {
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
            }, 50);

            // Set success state briefly
            setSuccessState(itemContainer);
            this.forEachCartItemQuantityControl(itemContainer, setSuccessState);

            // Clear state after brief success indication
            setTimeout(() => {
                clearState(itemContainer);
                this.forEachCartItemQuantityControl(itemContainer, clearState);
            }, 500);
        } catch (error) {
            console.error('Error updating cart item:', error);
            
            // Update increase button state even on error (to reflect current stock)
            const currentItem = this.cart?.items?.find((item: any) => 
                item.productId === productId && 
                JSON.stringify(item.extras || {}) === JSON.stringify(extras || {})
            );
            
            if (itemContainer.hasAttribute('data-combo-card') || currentItem) {
                this.updateIncreaseButtonState(itemContainer, currentItem);
            } else {
                // If item not found, disable increase button
                itemContainer.querySelectorAll('[data-quantity-increase]').forEach((btn) => {
                    btn.setAttribute('disabled', 'true');
                    btn.setAttribute('aria-disabled', 'true');
                });
            }
            if (itemContainer.hasAttribute('data-combo-card') && error instanceof Error && error.message) {
                const limit = itemContainer.querySelector('[data-combo-limit-message]');
                if (limit) {
                    limit.textContent = error.message;
                    limit.classList.remove('hidden');
                }
            }
            
            // Set failed state
            setFailedState(itemContainer);
            this.forEachCartItemQuantityControl(itemContainer, setFailedState);
            
            // Clear after a delay
            setTimeout(() => {
                clearState(itemContainer);
                this.forEachCartItemQuantityControl(itemContainer, clearState);
            }, 2000);
        } finally {
            this.loading = false;
        }
    }

    private async removeCartItemFromElement(itemContainer: HTMLElement): Promise<void> {
        const productId = itemContainer.getAttribute('data-product-id');
        if (!productId) return;

        const extras = this.getItemExtrasFromElement(itemContainer);

        try {
            this.loading = true;
            const cartId = getCartId();
            if (!cartId) return;

            const response = await fetch(CART_API.removeItem, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId,
                    extras: Object.keys(extras).length > 0 ? extras : undefined,
                    appliedOfferId: itemContainer.getAttribute('data-applied-offer-id') || undefined
                })
            });

            if (!response.ok) {
                throw new Error('Failed to remove cart item');
            }

            const data = await response.json();
            this.cart = data.cart;
            updateCartCount(getCartItemCount(this.cart));

            // Dispatch cart-updated event for product details page to refresh stock
            setTimeout(() => {
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
            }, 50);
        } catch (error) {
            console.error('Error removing cart item:', error);
            throw error;
        } finally {
            this.loading = false;
        }
    }

    private setCustomisationEditMode(itemContainer: HTMLElement, editing: boolean): void {
        const editForm = itemContainer.querySelector('[data-customisation-edit-form]') as HTMLElement | null;

        if (editing) {
            itemContainer.querySelectorAll('[data-customisation-section]').forEach((section) => {
                section.classList.add('!hidden');
            });
            editForm?.classList.remove('!hidden');
            return;
        }

        editForm?.classList.add('!hidden');

        const isCustomisable = itemContainer.getAttribute('data-is-customisable') === 'true';
        const extras = this.getItemExtrasFromElement(itemContainer);
        this.updateCustomisationUI(itemContainer, extras, isCustomisable);
    }

    private handleEditCustomisation(button: HTMLElement): void {
        const itemContainer = button.closest('[data-cart-item]') as HTMLElement;
        if (!itemContainer) return;

        // Hide any other open edit forms first
        this.closeAllEditForms();

        // Store reference to the item container being edited
        this.editingItemContainer = itemContainer;

        // Get current customisation from extras
        const extras = this.getItemExtrasFromElement(itemContainer);
        const currentCustomisation = extras.customisation || '';

        // Find the edit form and textarea
        const editForm = itemContainer.querySelector('[data-customisation-edit-form]') as HTMLElement;
        const textarea = itemContainer.querySelector('[data-customisation-textarea]') as HTMLTextAreaElement;
        const saveBtn = itemContainer.querySelector('[data-save-edit-customisation]') as HTMLButtonElement;

        if (editForm && textarea && saveBtn) {
            // Set the textarea value and store original value
            textarea.value = currentCustomisation;
            textarea.setAttribute('data-original-value', currentCustomisation);
            
            // Show edit form in place of customisation text
            this.setCustomisationEditMode(itemContainer, true);
            
            // Initially disable save button (no changes yet)
            saveBtn.setAttribute('disabled', 'true');
            
            // Focus on textarea
            setTimeout(() => {
                textarea.focus();
            }, 100);
        }
    }

    private handleCancelEditCustomisation(button: HTMLElement): void {
        const itemContainer = button.closest('[data-cart-item]') as HTMLElement;
        if (!itemContainer) return;

        this.setCustomisationEditMode(itemContainer, false);

        // Clear editing state if this was the item being edited
        if (this.editingItemContainer === itemContainer) {
            this.editingItemContainer = null;
        }
    }

    private closeAllEditForms(): void {
        const allEditForms = this.cartPage?.querySelectorAll('[data-customisation-edit-form]');
        allEditForms?.forEach(form => {
            const itemContainer = (form as HTMLElement).closest('[data-cart-item]') as HTMLElement | null;
            if (itemContainer) {
                this.setCustomisationEditMode(itemContainer, false);
            } else {
                (form as HTMLElement).classList.add('!hidden');
            }
        });
    }

    private async saveEditCustomisation(button: HTMLElement): Promise<void> {
        const itemContainer = button.closest('[data-cart-item]') as HTMLElement;
        if (!itemContainer) return;

        // Check if button is disabled (no changes)
        if (button.hasAttribute('disabled')) {
            return;
        }

        const textarea = itemContainer.querySelector('[data-customisation-textarea]') as HTMLTextAreaElement;
        if (!textarea) return;

        const newCustomisation = textarea.value.trim();
        const productId = itemContainer.getAttribute('data-product-id');
        if (!productId) return;

        const extras = this.getItemExtrasFromElement(itemContainer);
        const currentCustomisation = extras.customisation || '';

        // If customisation hasn't changed, just close the form
        if (newCustomisation === currentCustomisation) {
            this.handleCancelEditCustomisation(button);
            return;
        }

        // Update the customisation in extras
        const updatedExtras = { ...extras };
        if (newCustomisation) {
            updatedExtras.customisation = newCustomisation;
        } else {
            delete updatedExtras.customisation;
        }

        // Disable save button during update
        const saveBtn = itemContainer.querySelector('[data-save-edit-customisation]') as HTMLElement;
        const buttonText = saveBtn?.querySelector('[data-button-text]') as HTMLElement;
        const loadingText = saveBtn?.querySelector('[data-loading-text]') as HTMLElement;
        
        if (saveBtn) {
            // Set loading state on button
            setLoadingState(saveBtn);
            saveBtn.setAttribute('disabled', 'true');
            
            // Show loading state, hide button text
            if (buttonText) buttonText.classList.add('hidden');
            if (loadingText) loadingText.classList.remove('hidden');
        }

        try {
            // Remove the old item and add it back with updated customisation
            const cartId = getCartId();
            if (!cartId) {
                throw new Error('Cart ID not found');
            }

            // Get current quantity
            const quantityDisplay = itemContainer.querySelector('[data-quantity-display]') as HTMLElement;
            const quantityInput = itemContainer.querySelector('[data-quantity-input]') as HTMLInputElement;
            const quantity = quantityInput ? parseInt(quantityInput.value) : parseInt(quantityDisplay?.textContent || '1') || 1;

            // Remove old item
            await fetch(CART_API.removeItem, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId,
                    extras: Object.keys(extras).length > 0 ? extras : undefined
                })
            });

            // Add item back with updated customisation
            const response = await fetch(CART_API.addItem, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cartId,
                    productId,
                    quantity,
                    extras: Object.keys(updatedExtras).length > 0 ? updatedExtras : undefined
                })
            });

            if (!response.ok) {
                throw new Error('Failed to update customisation');
            }

            const data = await response.json();
            this.cart = data.cart;
            updateCartCount(getCartItemCount(this.cart));

            // Dispatch cart-updated event for product details page to refresh stock
            setTimeout(() => {
                document.dispatchEvent(new CustomEvent('cart-updated', { bubbles: true }));
            }, 50);

            // Update the item's data-extras attribute with new customisation
            itemContainer.setAttribute('data-extras', JSON.stringify(updatedExtras).replace(/"/g, '&quot;'));

            // Close edit form and restore customisation display
            const isCustomisable = itemContainer.getAttribute('data-is-customisable') === 'true';
            this.setCustomisationEditMode(itemContainer, false);
            this.updateCustomisationUI(itemContainer, updatedExtras, isCustomisable);

            // Update order summary and checkout button state
            this.updateOrderSummary();
            this.updateCheckoutButtonsState();
            
            // Clear editing state
            this.editingItemContainer = null;
        } catch (error) {
            console.error('Error updating customisation:', error);
            alert('Failed to update customisation. Please try again.');
        } finally {
            if (saveBtn) {
                saveBtn.removeAttribute('disabled');
                clearState(saveBtn);
                
                // Restore button text visibility
                if (buttonText) buttonText.classList.remove('hidden');
                if (loadingText) loadingText.classList.add('hidden');
            }
        }
    }
}

// Initialize cart page functionality
export function initCartPage(): void {
    new CartPageManager();
}




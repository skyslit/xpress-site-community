import { getCurrencySymbol } from './currency';
import { acceptedMarksForMethod, renderAcceptedPaymentMarks } from '../components/payment-marks';

function escapeCheckoutText(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Checkout API endpoints
const CHECKOUT_API = {
    cart: '/store/cart',
    checkoutContext: '/store/cart/checkout-context',
    couponApply: '/store/coupons/apply',
    couponRemove: '/store/coupons/remove',
    orders: '/store/orders',
    storeSettings: '/store/settings', // We'll need to add this endpoint
    postalLookup: '/store/postal-lookup',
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

function isPaymentMethodLimitActive(
    methods: { id: string }[],
    allowedIds: string[],
): boolean {
    return allowedIds.length > 0 && methods.length >= 2 && methods.some((m) => allowedIds.includes(m.id));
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
    return `${getCurrencySymbol()}${(Number.isFinite(n) ? n : 0).toFixed(2)}`;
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

// Helper to get cart ID from query (e.g. /checkout?cartId=xxx from Buy Now redirect)
function getCartIdFromQuery(): string | null {
    return new URLSearchParams(window.location.search).get('cartId');
}

// Helper to get cart ID from cookie
function getCartId(): string | null {
    const match = document.cookie.match(/cartId=([^;]+)/);
    return match ? match[1] : null;
}

// Countries list
const countries = [
    { code: "IN", name: "India", flag: "🇮🇳", isPrimary: true },
    { code: "US", name: "United States", flag: "🇺🇸", isPrimary: false },
    { code: "GB", name: "United Kingdom", flag: "🇬🇧", isPrimary: false },
    { code: "CA", name: "Canada", flag: "🇨🇦", isPrimary: false },
    { code: "AU", name: "Australia", flag: "🇦🇺", isPrimary: false },
    { code: "DE", name: "Germany", flag: "🇩🇪", isPrimary: false },
    { code: "FR", name: "France", flag: "🇫🇷", isPrimary: false },
    { code: "IT", name: "Italy", flag: "🇮🇹", isPrimary: false },
    { code: "ES", name: "Spain", flag: "🇪🇸", isPrimary: false },
    { code: "NL", name: "Netherlands", flag: "🇳🇱", isPrimary: false },
    { code: "SG", name: "Singapore", flag: "🇸🇬", isPrimary: false },
    { code: "AE", name: "United Arab Emirates", flag: "🇦🇪", isPrimary: false },
];

function savedCountryName(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    return countries.find((country) => country.code === raw.toUpperCase())?.name ?? raw;
}

// Indian states list (aligned with Expo tax-settings INDIAN_STATES) — single source of truth
const indianStates = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chattisgarh",
    "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
    "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
    "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
    "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
];

/** Map postalcodes-india state names onto indianStates select values. */
const POSTAL_STATE_ALIASES: Record<string, string> = {
    'Andaman & Nicobar Islands': 'Andaman and Nicobar Islands',
    'Jammu & Kashmir': 'Jammu and Kashmir',
    Pondicherry: 'Puducherry',
};

function normalizePostalStateName(state: string): string {
    const trimmed = state.trim();
    return POSTAL_STATE_ALIASES[trimmed] ?? trimmed;
}
/** Returns effective state value for a country (India → state, else stateInput). */
function effectiveState(country: string, state: string, stateInput: string): string {
    return country === 'India' ? state : stateInput;
}

const STATE_SELECTOR = '[data-field="state"]';
const STATE_INPUT_SELECTOR = '[data-field="state-input"]';



// Phone prefixes
const phonePrefixes = [
    { code: "+91", country: "India", flag: "🇮🇳", isPopular: true },
    { code: "+1", country: "USA/Canada", flag: "🇺🇸", isPopular: true },
    { code: "+44", country: "UK", flag: "🇬🇧", isPopular: true },
    { code: "+49", country: "Germany", flag: "🇩🇪", isPopular: true },
    { code: "+33", country: "France", flag: "🇫🇷", isPopular: true },
    { code: "+39", country: "Italy", flag: "🇮🇹", isPopular: true },
    { code: "+34", country: "Spain", flag: "🇪🇸", isPopular: true },
    { code: "+31", country: "Netherlands", flag: "🇳🇱", isPopular: true },
    { code: "+65", country: "Singapore", flag: "🇸🇬", isPopular: true },
    { code: "+971", country: "UAE", flag: "🇦🇪", isPopular: true },
];

// Initialize checkout
export function initCheckout(): void {
    const checkoutPage = document.querySelector('[data-checkout-page]');
    if (checkoutPage) {
        new CheckoutManager();
    }
}

// Checkout Manager Class
export class CheckoutManager {
    private checkoutPage: HTMLElement | null;
    private currentStep: number = 1;
    private cart: any = null;
    private storeSettings: any = null;
    private loading: boolean = false;
    private deliveryForm: any = {
        name: '',
        email: '',
        phone: '',
        phonePrefix: '',
        secondaryPhone: '',
        secondaryPhonePrefix: '',
        address: '',
        city: '',
        country: '',
        state: '',
        stateInput: '',
        pinCode: ''
    };
    private formErrors: any = {};
    private paymentMethod: string = '';
    private paymentMethods: any[] = [];
    private selectedDeliveryOptionId: string | null = null;
    private showUpiDrawer: boolean = false;
    private upiTransactionId: string = '';
    /** UPI drawer opened from COD prepayment modal (amount = amountDueNow, order payment = COD). */
    private upiDrawerForCodPrepayment = false;
    /** COD prepayment: modal to pick an online method for amountDueNow. */
    private showCodPrepaymentModal = false;
    private codPrepaymentMethodId = '';
    private codPrepaymentModalRoot: HTMLElement | null = null;
    private selectedAddressIndex: number | null = null;
    private pendingDeleteAddressIndex: number | null = null;
    /** True when cart was loaded from URL query (Buy Now), not from cookie */
    private cartLoadedFromQuery: boolean = false;
    /** Last applied coupon code (session hint until cart refresh returns `cart.coupons`). */
    private appliedCouponCode: string = '';
    /** Cache key to avoid re-rendering payment method radios when cart methods unchanged. */
    private lastRenderedPaymentMethodsKey = '';
    /** Cache key to avoid re-rendering delivery option radios when cart fees unchanged. */
    private lastRenderedDeliveryOptionsKey = '';
    /** In-flight checkout-context saves (delivery/payment) for shared summary loading state. */
    private checkoutContextSavingCount = 0;
    constructor() {
        this.checkoutPage = document.querySelector('[data-checkout-page]');
        if (this.checkoutPage) {
            this.deliveryForm = this.emptyDeliveryForm();
            this.init();
        }
    }

    private getStoreCountryCode(): string {
        const code = String(this.checkoutPage?.getAttribute('data-store-country-code') ?? '')
            .trim()
            .toUpperCase();
        // Missing countryCode → India (legacy stores)
        return code || 'IN';
    }

    private isIndiaStore(): boolean {
        return this.getStoreCountryDisplayName() === 'India';
    }

    private getStoreDialCode(): string {
        const dial = String(this.checkoutPage?.getAttribute('data-store-dial-code') ?? '').trim();
        return dial || '+91';
    }

    private emptyDeliveryForm(): typeof this.deliveryForm {
        const dial = this.getStoreDialCode();
        return {
            name: '',
            email: '',
            phone: '',
            phonePrefix: dial,
            secondaryPhone: '',
            secondaryPhonePrefix: dial,
            address: '',
            city: '',
            country: this.getStoreCountryDisplayName(),
            state: '',
            stateInput: '',
            pinCode: '',
        };
    }

    private async init(): Promise<void> {
        await this.loadCart();
        this.setupEventListeners();
        this.updateStepDisplay();
    }

    private async loadCart(): Promise<void> {
        try {
            this.showLoading();
            const queryCartId = getCartIdFromQuery();
            const cartId = queryCartId || getCartId();
            this.cartLoadedFromQuery = !!queryCartId;
            if (!cartId) {
                this.showEmptyCart();
                return;
            }

            const response = await fetch(`${CHECKOUT_API.cart}?cartId=${encodeURIComponent(cartId)}`);
            if (!response.ok) {
                throw new Error('Failed to load cart');
            }

            const data = await response.json();
            this.cart = data.cart;

            if (!this.cart || !this.cart.items || this.cart.items.length === 0) {
                this.showEmptyCart();
                return;
            }

            try {
                if (globalThis.__integrationMeta.meta_pixel === true) {
                    // @ts-ignore
                    if (typeof fbq === 'function') {
                        // @ts-ignore
                        fbq('track', 'InitiateCheckout');
                        console.log('fb.InitiateCheckout');
                    }
                }
            } catch (e) {
                console.error(e);
            }

            this.syncSelectedDeliveryOptionFromCart();
            this.syncPaymentMethodsFromCart();
            this.syncSelectedPaymentMethodFromCart();
            this.syncSelectedPrepaymentMethodFromCart();
            if (!this.paymentMethod && this.paymentMethods.length > 0) {
                this.paymentMethod = this.paymentMethods[0].id;
            }
            this.renderPaymentMethodsList();
            this.updateUpiTransactionIdOptionalUI();
            this.updateEmailOptionalUI();
            this.showCheckoutContent();
            this.updateOrderSummary();
        } catch (error) {
            console.error('Error loading cart:', error);
            this.showError('Failed to load cart. Please try again.');
        }
    }

    /**
     * Refresh cart totals/tax using optional pincode and country.
     * Calls GET /store/cart so server recomputes totalTax/totalWithTax (and delivery fee: international when country differs from store).
     */
    private async refreshCartWithPincode(pinCode?: string, country?: string): Promise<void> {
        const cartId = getCartIdFromQuery() || getCartId() || this.cart?._id;
        if (!cartId) return;

        const params = new URLSearchParams({ cartId: String(cartId) });
        const code = typeof pinCode === 'string' ? pinCode.trim() : '';
        if (code) params.set('pincode', code);
        const countryValue = (country ?? this.deliveryForm.country).trim();
        if (countryValue) params.set('country', countryValue);
        if (this.selectedDeliveryOptionId) params.set('deliveryOptionId', this.selectedDeliveryOptionId);

        try {
            const response = await fetch(`${CHECKOUT_API.cart}?${params.toString()}`, { credentials: 'include' });
            if (!response.ok) return;
            const data = await response.json();
            if (data?.cart) {
                this.cart = data.cart;
                this.syncSelectedDeliveryOptionFromCart();
                this.syncSelectedPaymentMethodFromCart();
                this.syncSelectedPrepaymentMethodFromCart();
                this.syncPaymentMethodsFromCart();
                this.renderDeliveryOptions();
                this.renderPaymentMethodsList();
                this.updateOrderSummary();
                this.updateUpiTransactionIdOptionalUI();
                this.updateEmailOptionalUI();
            }
        } catch (error) {
            console.error('Error refreshing cart with pincode:', error);
        }
    }

    private getCheckoutCustomerAddress(): {
        name: string;
        email: string;
        phone: string;
        secondaryPhone?: string;
        address: string;
        city: string;
        country: string;
        state: string;
        pinCode: string;
    } {
        const cartAddr = (
            this.cart as {
                customerAddress?: {
                    name?: string;
                    email?: string;
                    phone?: string;
                    address?: string;
                    city?: string;
                    country?: string;
                    state?: string;
                    pinCode?: string;
                } | null;
            }
        )?.customerAddress;
        const cartLoc = (this.cart as { deliveryLocation?: { pincode?: string; country?: string } | null })
            ?.deliveryLocation;
        const phone =
            `${this.deliveryForm.phonePrefix ?? ''} ${this.deliveryForm.phone ?? ''}`.trim() ||
            String(cartAddr?.phone ?? '').trim();
        const secondaryPhone = this.isSecondaryPhoneEnabled() ? this.getFormattedSecondaryPhone() : '';

        return {
            name: String(this.deliveryForm.name ?? cartAddr?.name ?? '').trim(),
            email: String(this.deliveryForm.email ?? cartAddr?.email ?? '').trim(),
            phone,
            ...(secondaryPhone ? { secondaryPhone } : {}),
            address: String(this.deliveryForm.address ?? cartAddr?.address ?? '').trim(),
            city: String(this.deliveryForm.city ?? cartAddr?.city ?? '').trim(),
            country: String(this.deliveryForm.country ?? cartLoc?.country ?? cartAddr?.country ?? 'India').trim(),
            state: String(this.getStateValue() || cartAddr?.state || '').trim(),
            pinCode: String(this.deliveryForm.pinCode ?? cartLoc?.pincode ?? cartAddr?.pinCode ?? '').trim(),
        };
    }

    /** Persist checkout context (location, delivery option, payment method, or COD prepayment method). */
    private async saveCheckoutContext(
        mode:
            | 'update-location'
            | 'update-delivery-option'
            | 'update-payment-method'
            | 'update-prepayment-method',
        optionId?: string
    ): Promise<{ ok: boolean; cartFromResponse: boolean }> {
        const cartId = getCartIdFromQuery() || getCartId() || this.cart?._id;
        if (!cartId) return { ok: false, cartFromResponse: false };

        const customerAddress = this.getCheckoutCustomerAddress();
        const payload: Record<string, unknown> = {
            cartId: String(cartId),
            customerAddress,
            mode,
        };
        if (mode === 'update-delivery-option' && optionId) {
            payload.deliveryOptionId = optionId;
        }
        if (mode === 'update-payment-method' && optionId) {
            payload.paymentMethodId = optionId;
        }
        if (mode === 'update-prepayment-method' && optionId) {
            payload.prepaymentMethodId = optionId;
        }

        const contextLoadingMode =
            mode === 'update-delivery-option' ||
            mode === 'update-payment-method' ||
            mode === 'update-prepayment-method'
                ? mode
                : null;
        if (contextLoadingMode) {
            this.beginCheckoutContextSave(contextLoadingMode);
        }

        try {
            const res = await fetch(CHECKOUT_API.checkoutContext, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                return { ok: false, cartFromResponse: false };
            }
            const data = await res.json().catch(() => ({}));
            if (data?.cart) {
                this.cart = data.cart;
                this.syncSelectedDeliveryOptionFromCart();
                this.syncSelectedPaymentMethodFromCart();
                this.syncSelectedPrepaymentMethodFromCart();
                this.syncPaymentMethodsFromCart();
                this.renderDeliveryOptions();
                this.renderPaymentMethodsList();
                this.updateOrderSummary();
                this.updateUpiTransactionIdOptionalUI();
                if (this.showCodPrepaymentModal) {
                    this.updateCodPrepaymentModalAmounts();
                    this.updateCodPrepaymentModalMethodSelection();
                }
                return { ok: true, cartFromResponse: true };
            }
            return { ok: true, cartFromResponse: false };
        } catch (error) {
            console.error('Error saving checkout context:', error);
            return { ok: false, cartFromResponse: false };
        } finally {
            if (contextLoadingMode) {
                this.endCheckoutContextSave(contextLoadingMode);
            }
        }
    }

    private getSelectedDeliveryOptionFromCart(): {
        id: string;
        title?: string;
        expectedDeliveryDate?: string;
    } | null {
        const options = this.cart?.deliveryOptionsWithFees as
            | Array<{ id: string; title?: string; expectedDeliveryDate?: string }>
            | undefined;
        if (!options?.length) return null;

        const selectedId =
            (this.cart as { selectedDeliveryOptionId?: string })?.selectedDeliveryOptionId ||
            this.selectedDeliveryOptionId;
        return options.find((o) => o.id === selectedId) || options[0];
    }

    /** Align client selection with cart (backend prefers primary, then free, then first option). */
    private syncSelectedDeliveryOptionFromCart(): void {
        const cartAny = this.cart as {
            selectedDeliveryOptionId?: string;
            deliveryOptionsWithFees?: Array<{ id: string }>;
        } | null;
        if (!cartAny) return;

        if (typeof cartAny.selectedDeliveryOptionId === 'string' && cartAny.selectedDeliveryOptionId) {
            this.selectedDeliveryOptionId = cartAny.selectedDeliveryOptionId;
            return;
        }

        const first = cartAny.deliveryOptionsWithFees?.[0];
        if (first?.id) {
            this.selectedDeliveryOptionId = first.id;
        }
    }

    /** Align client selection with cart (backend may pre-select first payment method). */
    private syncSelectedPaymentMethodFromCart(): void {
        const cartAny = this.cart as {
            selectedPaymentMethodId?: string;
            paymentMethods?: Array<{ id: string }>;
        } | null;
        if (!cartAny) return;

        if (typeof cartAny.selectedPaymentMethodId === 'string' && cartAny.selectedPaymentMethodId) {
            this.paymentMethod = cartAny.selectedPaymentMethodId;
            return;
        }

        const first = cartAny.paymentMethods?.[0];
        if (first?.id) {
            this.paymentMethod = first.id;
        }
    }

    private getSelectedPrepaymentMethodId(): string {
        const cartAny = this.cart as { selectedPrepaymentMethodId?: string } | null;
        return String(cartAny?.selectedPrepaymentMethodId ?? this.codPrepaymentMethodId ?? '').trim();
    }

    /** Align COD prepayment modal selection with `cart.selectedPrepaymentMethodId`. */
    private syncSelectedPrepaymentMethodFromCart(): void {
        const cartAny = this.cart as { selectedPrepaymentMethodId?: string } | null;
        if (!cartAny) return;

        const id = String(cartAny.selectedPrepaymentMethodId ?? '').trim();
        if (!id) return;

        const allowed = this.getCodPrepaymentPaymentMethods().some(
            (method) => String(method?.id ?? '').toLowerCase() === id.toLowerCase()
        );
        if (allowed) {
            this.codPrepaymentMethodId = id;
        }
    }

    /** Copy `cart.paymentMethods` into client state (sorted with COD last). */
    private syncPaymentMethodsFromCart(): void {
        const methods = (this.cart as { paymentMethods?: any[] } | null)?.paymentMethods;
        this.paymentMethods = this.sortPaymentMethods(Array.isArray(methods) ? methods : []);
    }

    private sortPaymentMethods(methods: any[]): any[] {
        const group = (method: any) => method?.id === 'cod' ? 2 : method?.id === 'upi' ? 1 : 0;
        return [...methods].sort((a, b) => {
            const groupDiff = group(a) - group(b);
            if (groupDiff !== 0) return groupDiff;
            const orderA = Number(a?.sortOrder);
            const orderB = Number(b?.sortOrder);
            const sortA = Number.isFinite(orderA) ? orderA : 0;
            const sortB = Number.isFinite(orderB) ? orderB : 0;
            if (sortA !== sortB) return sortA - sortB;
            return String(a?.name || a?.id || '').localeCompare(String(b?.name || b?.id || ''));
        });
    }

    /** Persist first payment method when cart has none selected yet (requires saved delivery location). */
    private async ensureDefaultPaymentMethodSelected(): Promise<void> {
        if (!this.paymentMethods.length) return;

        const cartAny = this.cart as { selectedPaymentMethodId?: string } | null;
        if (cartAny?.selectedPaymentMethodId) {
            this.paymentMethod = cartAny.selectedPaymentMethodId;
            return;
        }

        const firstId = this.paymentMethods[0]?.id;
        if (!firstId) return;

        const { pinCode, country } = this.getCheckoutCustomerAddress();
        if (!pinCode || !country) {
            this.paymentMethod = firstId;
            return;
        }

        this.paymentMethod = firstId;
        await this.saveCheckoutContext('update-payment-method', firstId);
    }

    private isEmailRequired(): boolean {
        return this.cart?.isEmailRequired !== false;
    }

    private isSecondaryPhoneEnabled(): boolean {
        return this.cart?.isSecondaryPhoneEnabled === true &&
            !!this.checkoutPage?.querySelector('[data-field="secondaryPhone"]');
    }

    private isSecondaryPhoneRequired(): boolean {
        return this.isSecondaryPhoneEnabled() && this.cart?.isSecondaryPhoneRequired === true;
    }

    private savedAddressMissingRequiredFields(address: any): boolean {
        if (this.isEmailRequired() && !String(address?.email ?? '').trim()) return true;
        return this.isSecondaryPhoneRequired() && !address?.secondaryPhone;
    }

    private getFormattedSecondaryPhone(): string {
        const number = this.deliveryForm.secondaryPhone.trim();
        return number ? `${this.deliveryForm.secondaryPhonePrefix} ${number}` : '';
    }

    private updateEmailOptionalUI(): void {
        const optional = !this.isEmailRequired();
        this.checkoutPage?.querySelector('[data-email-optional-label]')?.classList.toggle('hidden', !optional);
    }

    private updateUpiTransactionIdOptionalUI(): void {
        const upiMethod = this.paymentMethods.find((m) => m?.id === 'upi');
        const optional = !upiMethod || upiMethod.upiRequireTransactionId !== true;

        const drawer = this.checkoutPage?.querySelector('[data-upi-drawer]') as HTMLElement | null;
        drawer?.setAttribute('data-upi-require-transaction-id', optional ? 'false' : 'true');

        this.checkoutPage?.querySelector('[data-upi-transaction-id-optional-label]')?.classList.toggle('hidden', !optional);
        this.checkoutPage?.querySelector('[data-upi-transaction-id-required-note]')?.classList.toggle('hidden', optional);

        const hintEl = this.checkoutPage?.querySelector('[data-upi-transaction-id-hint]') as HTMLElement | null;
        if (hintEl) {
            hintEl.textContent = optional
                ? 'After payment, enter the transaction ID shown in your UPI app (optional)'
                : 'After payment, enter the transaction ID shown in your UPI app';
        }
    }

    private setupEventListeners(): void {
        // Back button - go to previous step, or product details (if Buy Now) / cart if on step 1
        const backButton = this.checkoutPage?.querySelector('[data-back-button]');
        backButton?.addEventListener('click', () => {
            if (this.currentStep > 1) {
                this.handlePrevStep();
            } else {
                // If cartId in URL (Buy Now), go to product details; otherwise go to cart
                if (getCartIdFromQuery() && this.cart?.items?.[0]) {
                    const slug = this.cart.items[0].normalizedProduct?.slug;
                    if (slug) {
                        window.location.href = '/products/' + encodeURIComponent(slug);
                        return;
                    }
                }
                window.location.href = '/cart';
            }
        });

        // Retry button
        const retryButton = this.checkoutPage?.querySelector('[data-retry-checkout]');
        retryButton?.addEventListener('click', () => {
            this.loadCart();
        });

        // Qty mismatch modal controls
        const qtyMismatchModal = this.checkoutPage?.querySelector('[data-qty-mismatch-modal]') as HTMLElement | null;
        const qtyMismatchGoCart = this.checkoutPage?.querySelector('[data-qty-mismatch-go-cart]') as HTMLElement | null;
        const qtyMismatchCloseButtons = qtyMismatchModal?.querySelectorAll('button[aria-label="Close"]') || null;

        qtyMismatchGoCart?.addEventListener('click', () => {
            this.navigateAfterCheckoutCartAttention();
        });

        // Close modal on Escape key
        if (qtyMismatchModal) {
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !qtyMismatchModal.classList.contains('hidden')) {
                    this.hideQtyMismatchModal();
                }
            });
        }

        // Close modal when clicking the X icon in header (any theme)
        if (qtyMismatchCloseButtons && qtyMismatchCloseButtons.length > 0) {
            qtyMismatchCloseButtons.forEach((btn) => {
                btn.addEventListener('click', () => this.hideQtyMismatchModal());
            });
        }

        // Delete address confirmation modal
        const deleteAddressModal = this.checkoutPage?.querySelector('[data-delete-address-modal]') as HTMLElement | null;
        const deleteAddressBackdrop = this.checkoutPage?.querySelector('[data-delete-address-backdrop]') as HTMLElement | null;
        const deleteAddressCancelButtons = this.checkoutPage?.querySelectorAll('[data-delete-address-cancel]') || null;
        const deleteAddressConfirm = this.checkoutPage?.querySelector('[data-delete-address-confirm]') as HTMLElement | null;

        deleteAddressConfirm?.addEventListener('click', () => {
            this.confirmDeleteAddress();
        });

        deleteAddressCancelButtons?.forEach((btn) => {
            btn.addEventListener('click', () => this.hideDeleteAddressModal());
        });

        deleteAddressBackdrop?.addEventListener('click', () => this.hideDeleteAddressModal());

        if (deleteAddressModal) {
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !deleteAddressModal.classList.contains('hidden')) {
                    this.hideDeleteAddressModal();
                }
            });
        }

        // Step navigation
        const nextStepButtons = this.checkoutPage?.querySelectorAll('[data-next-step]');
        nextStepButtons?.forEach(button => {
            button.addEventListener('click', async (e) => {
                const target = e.target as HTMLButtonElement;
                // Disable the button immediately when clicked
                target.disabled = true;
                await this.handleNextStep();
            });
        });

        const prevStepButtons = this.checkoutPage?.querySelectorAll('[data-prev-step]');
        prevStepButtons?.forEach(button => {
            button.addEventListener('click', () => this.handlePrevStep());
        });

        // Form fields
        this.setupFormListeners();

        this.checkoutPage?.querySelectorAll('[data-coupon-apply-button]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const section = (btn as HTMLElement).closest('[data-coupon-section]');
                void this.handleCouponApply(section);
            });
        });

        this.checkoutPage?.querySelectorAll('[data-coupon-code-input]').forEach((input) => {
            input.addEventListener('input', () => {
                const section = (input as HTMLElement).closest('[data-coupon-section]');
                this.clearCouponApplyError(section);
            });
        });

        this.checkoutPage?.querySelectorAll('[data-coupon-remove-button]').forEach((btn) => {
            btn.addEventListener('click', () => {
                void this.handleCouponRemove();
            });
        });

        // Saved addresses - "Add new address" button
        const addNewAddressButton = this.checkoutPage?.querySelector('[data-add-new-address]') as HTMLButtonElement;
        addNewAddressButton?.addEventListener('click', (e) => {
            e.preventDefault();
            this.showAddressForm();
        });
        
        // Delivery option selection (options rendered from cart.deliveryOptionsWithFees)
        const deliveryOptionsList = this.checkoutPage?.querySelector('[data-delivery-options-list]');
        deliveryOptionsList?.addEventListener('change', (e) => {
            const target = e.target as HTMLInputElement;
            if (target?.name !== 'deliveryOption' || !target.value) return;
            const listEl = this.checkoutPage?.querySelector('[data-delivery-options-list]') as HTMLElement | null;
            if (listEl?.getAttribute('aria-busy') === 'true') return;
            this.selectedDeliveryOptionId = target.value;
            this.updateDeliveryOptionSelectionUI();
            void this.saveCheckoutContext('update-delivery-option', target.value);
        });

        // Payment method selection (rendered from cart.paymentMethods in renderPaymentMethodsList)
        
        // Place order - attach to all place order buttons
        const placeOrderButtons = this.checkoutPage?.querySelectorAll('[data-place-order]');
        placeOrderButtons?.forEach(button => {
            button.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                // If payment method is UPI (direct UPI), show UPI drawer instead of placing order
                if (this.paymentMethod === 'upi') {
                    this.showUpiDrawer = true;
                    this.updateUpiDrawer();
                    // Prevent body scroll when drawer is open
                    document.body.style.overflow = 'hidden';
                } else if (this.shouldPromptCodPrepayment()) {
                    this.openCodPrepaymentModal();
                } else {
                    this.handlePlaceOrder(undefined, { clickedPlaceOrderButton: button as HTMLElement });
                }
            });
        });

        // Load and display address form on init
        this.loadSavedAddresses();

        // UPI drawer
        const closeUpiDrawerButton = this.checkoutPage?.querySelector('[data-close-upi-drawer]');
        closeUpiDrawerButton?.addEventListener('click', () => this.closeUpiDrawer());

        // Close UPI drawer when clicking backdrop
        const upiDrawerBackdrop = this.checkoutPage?.querySelector('[data-upi-drawer-backdrop]');
        upiDrawerBackdrop?.addEventListener('click', () => this.closeUpiDrawer());

        const copyUpiIdButton = this.checkoutPage?.querySelector('[data-copy-upi-id]');
        copyUpiIdButton?.addEventListener('click', () => this.handleCopyUpiId());

        const toggleUpiQrButton = this.checkoutPage?.querySelector('[data-toggle-upi-qr]');
        toggleUpiQrButton?.addEventListener('click', () => this.toggleUpiQrPanel());

        const confirmUpiPaymentButton = this.checkoutPage?.querySelector('[data-confirm-upi-payment]');
        confirmUpiPaymentButton?.addEventListener('click', () => this.handleConfirmUpiPayment());

        const upiTransactionIdInput = this.checkoutPage?.querySelector('[data-upi-transaction-id]');
        upiTransactionIdInput?.addEventListener('input', () => this.updateUpiConfirmButtonState());
    }

    /** Sync deliveryForm values to DOM only (no listeners). Use after selectAddress or reset. */
    private syncDeliveryFormToFields(): void {
        const nameField = this.checkoutPage?.querySelector('[data-field="name"]') as HTMLInputElement;
        const emailField = this.checkoutPage?.querySelector('[data-field="email"]') as HTMLInputElement;
        const phoneField = this.checkoutPage?.querySelector('[data-field="phone"]') as HTMLInputElement;
        const addressField = this.checkoutPage?.querySelector('[data-field="address"]') as HTMLTextAreaElement;
        const cityField = this.checkoutPage?.querySelector('[data-field="city"]') as HTMLInputElement;
        const countryInput = this.checkoutPage?.querySelector('[data-country-input]') as HTMLInputElement;
        const pinCodeField = this.checkoutPage?.querySelector('[data-field="pinCode"]') as HTMLInputElement;
        const phonePrefixField = this.checkoutPage?.querySelector('[data-phone-prefix-input]') as HTMLInputElement;
        const secondaryPhoneField = this.checkoutPage?.querySelector('[data-field="secondaryPhone"]') as HTMLInputElement;
        const secondaryPhonePrefixField = this.checkoutPage?.querySelector('[data-secondary-phone-prefix-input]') as HTMLInputElement;
        const { stateSelect, stateInput } = this.getStateFields();

        this.enforceStoreCountryOnlyIfNeeded();

        if (nameField) nameField.value = this.deliveryForm.name ?? '';
        if (emailField) emailField.value = this.deliveryForm.email ?? '';
        if (phoneField) phoneField.value = this.deliveryForm.phone ?? '';
        if (addressField) addressField.value = this.deliveryForm.address ?? '';
        if (cityField) cityField.value = this.deliveryForm.city ?? '';
        if (pinCodeField) pinCodeField.value = this.deliveryForm.pinCode ?? '';
        if (phonePrefixField) phonePrefixField.value = this.deliveryForm.phonePrefix ?? this.getStoreDialCode();
        if (secondaryPhoneField) secondaryPhoneField.value = this.deliveryForm.secondaryPhone ?? '';
        if (secondaryPhonePrefixField) secondaryPhonePrefixField.value = this.deliveryForm.secondaryPhonePrefix ?? this.getStoreDialCode();
        if (countryInput) countryInput.value = this.deliveryForm.country;
        if (stateSelect && this.deliveryForm.country === 'India') stateSelect.value = this.deliveryForm.state ?? '';
        if (stateInput && this.deliveryForm.country !== 'India') stateInput.value = this.deliveryForm.stateInput ?? '';
    }

    private setupFormListeners(): void {
        // Name
        const nameField = this.checkoutPage?.querySelector('[data-field="name"]') as HTMLInputElement;
        if (nameField && this.deliveryForm.name) {
            nameField.value = this.deliveryForm.name;
        }
        nameField?.addEventListener('input', (e) => {
            this.deliveryForm.name = (e.target as HTMLInputElement).value;
            this.clearFieldError('name');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });

        // Email
        const emailField = this.checkoutPage?.querySelector('[data-field="email"]') as HTMLInputElement;
        if (emailField && this.deliveryForm.email) {
            emailField.value = this.deliveryForm.email;
        }
        emailField?.addEventListener('input', (e) => {
            this.deliveryForm.email = (e.target as HTMLInputElement).value;
            this.clearFieldError('email');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });

        // Phone
        const phoneField = this.checkoutPage?.querySelector('[data-field="phone"]') as HTMLInputElement;
        if (phoneField && this.deliveryForm.phone) {
            phoneField.value = this.deliveryForm.phone;
        }
        phoneField?.addEventListener('input', (e) => {
            this.deliveryForm.phone = (e.target as HTMLInputElement).value;
            this.clearFieldError('phone');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });

        // Secondary phone
        const secondaryPhoneField = this.checkoutPage?.querySelector('[data-field="secondaryPhone"]') as HTMLInputElement;
        if (secondaryPhoneField && this.deliveryForm.secondaryPhone) {
            secondaryPhoneField.value = this.deliveryForm.secondaryPhone;
        }
        secondaryPhoneField?.addEventListener('input', (e) => {
            this.deliveryForm.secondaryPhone = (e.target as HTMLInputElement).value;
            this.clearFieldError('secondaryPhone');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });

        // Address
        const addressField = this.checkoutPage?.querySelector('[data-field="address"]') as HTMLTextAreaElement;
        if (addressField && this.deliveryForm.address) {
            addressField.value = this.deliveryForm.address;
        }
        addressField?.addEventListener('input', (e) => {
            this.deliveryForm.address = (e.target as HTMLTextAreaElement).value;
            this.clearFieldError('address');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });

        // City
        const cityField = this.checkoutPage?.querySelector('[data-field="city"]') as HTMLInputElement;
        if (cityField && this.deliveryForm.city) {
            cityField.value = this.deliveryForm.city;
        }
        cityField?.addEventListener('input', (e) => {
            this.deliveryForm.city = (e.target as HTMLInputElement).value;
            this.clearFieldError('city');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });

        // Country
        this.setupCountryInput();

        // State: select for India, text input for other countries
        const { stateSelect, stateInput } = this.getStateFields();
        this.populateStateSelect(stateSelect);
        this.updateStateFieldVisibility();
        if (stateSelect && this.deliveryForm.country === 'India' && this.deliveryForm.state) stateSelect.value = this.deliveryForm.state;
        if (stateInput && this.deliveryForm.country !== 'India' && this.deliveryForm.stateInput) stateInput.value = this.deliveryForm.stateInput;
        stateSelect?.addEventListener('change', () => {
            this.deliveryForm.state = stateSelect.value;
            this.clearFieldError('state');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });
        stateInput?.addEventListener('input', (e) => {
            this.deliveryForm.stateInput = (e.target as HTMLInputElement).value;
            this.clearFieldError('state');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        });

        // Pin Code
        const pinCodeField = this.checkoutPage?.querySelector('[data-field="pinCode"]') as HTMLInputElement;
        if (pinCodeField && this.deliveryForm.pinCode) {
            pinCodeField.value = this.deliveryForm.pinCode;
        }
        pinCodeField?.addEventListener('input', (e) => {
            this.deliveryForm.pinCode = (e.target as HTMLInputElement).value;
            this.clearFieldError('pinCode');
            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
            this.autofillAddressFromPincode();
        });

        // Phone prefix
        this.setupPhonePrefixInput('phonePrefix', 'phone-prefix');
        this.setupPhonePrefixInput('secondaryPhonePrefix', 'secondary-phone-prefix');
    }

    private async autofillAddressFromPincode(): Promise<void> {
        if (!this.isIndiaStore() || this.deliveryForm.country !== 'India') return;

        const pin = this.deliveryForm.pinCode.trim();
        if (!/^\d{6}$/.test(pin)) return;

        try {
            const response = await fetch(`${CHECKOUT_API.postalLookup}?pincode=${encodeURIComponent(pin)}`);
            if (!response.ok) return;

            const data = (await response.json()) as { city?: string; state?: string };
            if (!data.city || !data.state) return;
            if (this.deliveryForm.pinCode.trim() !== pin) return;

            const cityField = this.checkoutPage?.querySelector('[data-field="city"]') as HTMLInputElement | null;
            this.deliveryForm.city = data.city;
            if (cityField) cityField.value = data.city;
            this.clearFieldError('city');

            const normalizedState = normalizePostalStateName(data.state);
            const { stateSelect } = this.getStateFields();
            this.deliveryForm.state = normalizedState;
            if (stateSelect) stateSelect.value = normalizedState;
            this.clearFieldError('state');

            this.updateAddressRadioButtons();
            this.updateDeliverButtonState();
        } catch (error) {
            console.error('Error looking up pincode:', error);
        }
    }
    private setupCountryInput(): void {
        const countryInput = this.checkoutPage?.querySelector('[data-country-input]') as HTMLInputElement;
        const countryDropdown = this.checkoutPage?.querySelector('[data-country-dropdown]') as HTMLElement;
        const countryContainer = this.checkoutPage?.querySelector('[data-country-container]') as HTMLElement;
        
        if (!countryInput || !countryDropdown || !countryContainer) return;

        if (this.isStoreCountryOnlySelection()) {
            this.enforceStoreCountryOnlyIfNeeded();
            countryInput.value = this.getStoreCountryDisplayName();
            countryInput.setAttribute('disabled', 'true');
            countryInput.setAttribute('readonly', 'true');
            countryInput.classList.add('cursor-not-allowed', 'opacity-70');
            countryDropdown.classList.add('hidden');
            return;
        }

        countryInput.removeAttribute('disabled');
        countryInput.removeAttribute('readonly');
        countryInput.classList.remove('cursor-not-allowed', 'opacity-70');

        let countrySearch = '';
        let showDropdown = false;

        countryInput.addEventListener('input', (e) => {
            countrySearch = (e.target as HTMLInputElement).value;
            this.renderCountryDropdown(countrySearch);
            showDropdown = true;
            countryDropdown.classList.remove('hidden');
        });

        countryInput.addEventListener('focus', () => {
            if (countrySearch) {
                this.renderCountryDropdown(countrySearch);
            } else {
                this.renderCountryDropdown('');
            }
            showDropdown = true;
            countryDropdown.classList.remove('hidden');
        });

        countryInput.addEventListener('blur', () => {
            setTimeout(() => {
                showDropdown = false;
                countryDropdown.classList.add('hidden');
            }, 200);
        });

        if (countryInput) countryInput.value = this.deliveryForm.country;
    }

    private isStoreCountryOnlySelection(): boolean {
        const countryContainer = this.checkoutPage?.querySelector('[data-country-container]') as HTMLElement | null;
        return countryContainer?.getAttribute('data-force-store-country-only') === 'true';
    }

    private getStoreCountryDisplayName(): string {
        const code = this.getStoreCountryCode();
        return countries.find((c) => c.code === code)?.name || code;
    }

    private isStoreCountrySavedAddress(country: unknown): boolean {
        const storeCode = this.getStoreCountryCode();
        const storeName = this.getStoreCountryDisplayName().toUpperCase();
        const c = String(country ?? '').trim().toUpperCase();
        if (!c) return false;
        return c === storeCode || c === storeName || (c === 'INDIA' && storeCode === 'IN');
    }

    private shouldShowSavedAddress(address: any): boolean {
        if (!this.isStoreCountryOnlySelection()) return true;
        return this.isStoreCountrySavedAddress(address?.country);
    }

    private enforceStoreCountryOnlyIfNeeded(): void {
        if (!this.isStoreCountryOnlySelection()) return;
        this.deliveryForm.country = this.getStoreCountryDisplayName();
        if (this.deliveryForm.country === 'India') {
            this.deliveryForm.stateInput = '';
        } else {
            this.deliveryForm.state = '';
        }
        this.updateStateFieldVisibility();
        const countryInput = this.checkoutPage?.querySelector('[data-country-input]') as HTMLInputElement | null;
        if (countryInput) countryInput.value = this.deliveryForm.country;
    }

    /** State field DOM elements — single place for selectors (DRY). */
    private getStateFields(): { stateSelect: HTMLSelectElement | null; stateInput: HTMLInputElement | null } {
        return {
            stateSelect: this.checkoutPage?.querySelector(STATE_SELECTOR) as HTMLSelectElement | null,
            stateInput: this.checkoutPage?.querySelector(STATE_INPUT_SELECTOR) as HTMLInputElement | null
        };
    }

    /** Effective state value for current country (IN → state, else stateInput). */
    private getStateValue(): string {
        return effectiveState(this.deliveryForm.country, this.deliveryForm.state, this.deliveryForm.stateInput);
    }

    /** Clears both state fields in DOM and in form. */
    private clearStateFields(): void {
        const { stateSelect, stateInput } = this.getStateFields();
        this.deliveryForm.state = '';
        this.deliveryForm.stateInput = '';
        if (stateSelect) stateSelect.value = '';
        if (stateInput) stateInput.value = '';
    }

    /** Clears only the free-text state input (when switching to India). */
    private clearStateInputOnly(): void {
        this.deliveryForm.stateInput = '';
        const { stateInput } = this.getStateFields();
        if (stateInput) stateInput.value = '';
    }

    /** Populates state select with indianStates if empty. */
    private populateStateSelect(stateSelect: HTMLSelectElement | null): void {
        if (!stateSelect || stateSelect.options.length > 1) return;
        indianStates.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s;
            opt.textContent = s;
            stateSelect.appendChild(opt);
        });
    }

    private updateStateFieldVisibility(): void {
        const { stateSelect, stateInput } = this.getStateFields();
        if (!stateSelect || !stateInput) return;
        const isIndia = this.deliveryForm.country === 'India';
        // Hide select + chevron wrapper together (chevron is a sibling of <select>)
        const stateSelectWrap = stateSelect.parentElement;
        if (stateSelectWrap) stateSelectWrap.classList.toggle('hidden', !isIndia);
        else stateSelect.classList.toggle('hidden', !isIndia);
        stateInput.classList.toggle('hidden', isIndia);
    }

    private renderCountryDropdown(search: string): void {
        const countryDropdown = this.checkoutPage?.querySelector('[data-country-dropdown]') as HTMLElement;
        if (!countryDropdown) return;

        const filtered = countries.filter(c => 
            c.name.toLowerCase().includes(search.toLowerCase())
        );

        countryDropdown.innerHTML = '';

        if (search) {
            const customOption = document.createElement('button');
            customOption.className = 'w-full px-3 py-2 text-left hover:bg-gray-100 flex items-center gap-2';
            customOption.innerHTML = `
                <span>✅</span>
                <span class="font-medium">${search}</span>
                <span class="text-sm text-gray-600">Use this custom country</span>
            `;
            customOption.addEventListener('click', () => {
                this.deliveryForm.country = search;
                const countryInput = this.checkoutPage?.querySelector('[data-country-input]') as HTMLInputElement;
                if (countryInput) countryInput.value = search;
                countryDropdown.classList.add('hidden');
                this.clearStateFields();
                this.updateStateFieldVisibility();
                this.updateAddressRadioButtons();
                this.updateDeliverButtonState();
            });
            countryDropdown.appendChild(customOption);
        }

        const popularCountries = countries.filter(c => c.isPrimary);
        if (!search && popularCountries.length > 0) {
            const popularHeader = document.createElement('div');
            popularHeader.className = 'px-3 py-2 bg-gray-100 border-b border-gray-200';
            popularHeader.textContent = 'Popular Countries';
            countryDropdown.appendChild(popularHeader);
        }

        filtered.forEach(country => {
            const option = document.createElement('button');
            option.className = 'w-full px-3 py-2 text-left hover:bg-gray-100 flex items-center gap-2';
            option.innerHTML = `
                <span>${country.flag}</span>
                <span>${country.name}</span>
            `;
            option.addEventListener('click', () => {
                this.deliveryForm.country = country.name;
                const countryInput = this.checkoutPage?.querySelector('[data-country-input]') as HTMLInputElement;
                if (countryInput) countryInput.value = country.name;
                countryDropdown.classList.add('hidden');
                if (country.name !== 'India') this.clearStateFields();
                else this.clearStateInputOnly();
                this.updateStateFieldVisibility();
                this.updateAddressRadioButtons();
                this.updateDeliverButtonState();
            });
            countryDropdown.appendChild(option);
        });
    }

    private setupPhonePrefixInput(
        formKey: 'phonePrefix' | 'secondaryPhonePrefix',
        attrBase: 'phone-prefix' | 'secondary-phone-prefix'
    ): void {
        const prefixInput = this.checkoutPage?.querySelector(`[data-${attrBase}-input]`) as HTMLInputElement;
        const prefixDropdown = this.checkoutPage?.querySelector(`[data-${attrBase}-dropdown]`) as HTMLElement;
        
        if (!prefixInput || !prefixDropdown) return;

        let prefixSearch = '';

        prefixInput.addEventListener('input', (e) => {
            prefixSearch = (e.target as HTMLInputElement).value;
            this.renderPhonePrefixDropdown(prefixSearch, formKey, attrBase);
            prefixDropdown.classList.remove('hidden');
        });

        prefixInput.addEventListener('focus', () => {
            this.renderPhonePrefixDropdown(prefixSearch, formKey, attrBase);
            prefixDropdown.classList.remove('hidden');
        });

        prefixInput.addEventListener('blur', () => {
            setTimeout(() => prefixDropdown.classList.add('hidden'), 200);
        });

        if (this.deliveryForm[formKey]) {
            prefixInput.value = this.deliveryForm[formKey];
        }
    }

    private renderPhonePrefixDropdown(
        search: string,
        formKey: 'phonePrefix' | 'secondaryPhonePrefix',
        attrBase: 'phone-prefix' | 'secondary-phone-prefix'
    ): void {
        const prefixDropdown = this.checkoutPage?.querySelector(`[data-${attrBase}-dropdown]`) as HTMLElement;
        if (!prefixDropdown) return;

        const filtered = phonePrefixes.filter(p => 
            p.code.includes(search) || p.country.toLowerCase().includes(search.toLowerCase())
        );

        prefixDropdown.innerHTML = '';

        if (search) {
            const customOption = document.createElement('button');
            customOption.className = 'w-full px-3 py-2 text-left hover:bg-gray-100 flex items-center gap-2';
            customOption.innerHTML = `
                <span>✅</span>
                <span class="font-medium">${search}</span>
                <span class="text-sm text-gray-600">Use this custom code</span>
            `;
            customOption.addEventListener('click', () => {
                this.deliveryForm[formKey] = search;
                const prefixInput = this.checkoutPage?.querySelector(`[data-${attrBase}-input]`) as HTMLInputElement;
                if (prefixInput) prefixInput.value = search;
                prefixDropdown.classList.add('hidden');
            });
            prefixDropdown.appendChild(customOption);
        }

        const popularPrefixes = phonePrefixes.filter(p => p.isPopular);
        if (!search && popularPrefixes.length > 0) {
            const popularHeader = document.createElement('div');
            popularHeader.className = 'px-3 py-2 bg-gray-100 border-b border-gray-200';
            popularHeader.textContent = 'Popular Countries';
            prefixDropdown.appendChild(popularHeader);
        }

        filtered.forEach(prefix => {
            const option = document.createElement('button');
            option.className = 'w-full px-3 py-2 text-left hover:bg-gray-100 flex items-center gap-2';
            option.innerHTML = `
                <span>${prefix.flag}</span>
                <span class="font-medium">${prefix.code}</span>
                <span class="text-sm text-gray-600">${prefix.country}</span>
            `;
            option.addEventListener('click', () => {
                this.deliveryForm[formKey] = prefix.code;
                const prefixInput = this.checkoutPage?.querySelector(`[data-${attrBase}-input]`) as HTMLInputElement;
                if (prefixInput) prefixInput.value = prefix.code;
                prefixDropdown.classList.add('hidden');
            });
            prefixDropdown.appendChild(option);
        });
    }

    /**
     * Validates phone number format: digits only, exactly 10 characters.
     */
    private validatePhoneFormat(phone: string): string | null {
        const digits = phone.replace(/\D/g, '');
        if (digits.length !== 10) {
            return 'Please enter a valid phone number (10 digits)';
        }
        return null;
    }

    private validatePostalCodeFormat(pinCode: string): string | null {
        const code = pinCode.trim();
        if (!/^\d{6}$/.test(code)) return 'Please enter a valid 6-digit PIN code';
        return null;
    }

    private validateDeliveryForm(): boolean {
        this.formErrors = {};

        if (!this.deliveryForm.name.trim()) {
            this.formErrors.name = 'Name is required';
        }

        if (!this.deliveryForm.email.trim()) {
            if (this.isEmailRequired()) {
                this.formErrors.email = 'Email is required';
            }
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.deliveryForm.email)) {
            this.formErrors.email = 'Invalid email address';
        }

        if (!this.deliveryForm.phone.trim()) {
            this.formErrors.phone = 'Phone number is required';
        } else {
            const phoneError = this.validatePhoneFormat(this.deliveryForm.phone.trim());
            if (phoneError) this.formErrors.phone = phoneError;
        }

        if (this.isSecondaryPhoneEnabled()) {
            const secondaryPhone = this.deliveryForm.secondaryPhone.trim();
            if (!secondaryPhone) {
                if (this.isSecondaryPhoneRequired()) {
                    this.formErrors.secondaryPhone = 'Secondary phone number is required';
                }
            } else {
                const secondaryPhoneError = this.validatePhoneFormat(secondaryPhone);
                if (secondaryPhoneError) {
                    this.formErrors.secondaryPhone = secondaryPhoneError;
                } else if (
                    `${this.deliveryForm.secondaryPhonePrefix} ${secondaryPhone.replace(/\D/g, '')}` ===
                    `${this.deliveryForm.phonePrefix} ${this.deliveryForm.phone.replace(/\D/g, '')}`
                ) {
                    this.formErrors.secondaryPhone = 'Secondary phone number must be different from the phone number';
                }
            }
        }

        if (!this.deliveryForm.address.trim()) {
            this.formErrors.address = 'Address is required';
        }

        if (!this.deliveryForm.city.trim()) {
            this.formErrors.city = 'City is required';
        }

        if (!this.deliveryForm.country.trim()) {
            this.formErrors.country = 'Country is required';
        }

        if (!this.getStateValue().trim()) {
            this.formErrors.state = 'State is required';
        }

        // Pincode: required and format validation only for India; for other countries leave as customer wishes (no validation)
        if (this.deliveryForm.country === 'India') {
            if (!this.deliveryForm.pinCode.trim()) {
                this.formErrors.pinCode = 'Pin code is required';
            } else {
                const pinCodeError = this.validatePostalCodeFormat(this.deliveryForm.pinCode.trim());
                if (pinCodeError) this.formErrors.pinCode = pinCodeError;
            }
        }

        this.renderFormErrors();
        return Object.keys(this.formErrors).length === 0;
    }

    private renderFormErrors(): void {
        Object.keys(this.formErrors).forEach(field => {
            const errorElement = this.checkoutPage?.querySelector(`[data-field-error="${field}"]`) as HTMLElement;
            if (errorElement) {
                errorElement.textContent = this.formErrors[field];
                errorElement.classList.remove('hidden');
            }
        });
    }

    private clearFieldError(field: string): void {
        const errorElement = this.checkoutPage?.querySelector(`[data-field-error="${field}"]`) as HTMLElement;
        if (errorElement) {
            errorElement.classList.add('hidden');
        }
        delete this.formErrors[field];
    }

    private async handleNextStep(): Promise<void> {
        if (this.currentStep === 1) {
            this.setDeliverButtonsLoading(true);
            if (this.validateDeliveryForm()) {
                const { ok: saved, cartFromResponse } = await this.saveCheckoutContext('update-location');
                if (!saved) {
                    this.setDeliverButtonsLoading(false);
                    this.enableNextStepButtons();
                    this.showError('Failed to save delivery details. Please try again.');
                    return;
                }
                // POST returns computed cart; only GET refresh if response had no cart (fallback)
                if (!cartFromResponse) {
                    try {
                        await this.refreshCartWithPincode(this.deliveryForm.pinCode, this.deliveryForm.country);
                    } catch {
                        // Proceed with current cart if refresh fails
                    }
                }
                // Save address if checkbox is checked, or always persist when editing an existing saved address
                const saveAddressCheckbox = this.checkoutPage?.querySelector('[data-save-address-checkbox]') as HTMLInputElement;
                const isEditingSavedAddress = (this as any).editingAddressIndex !== undefined && (this as any).editingAddressIndex !== null;
                if (saveAddressCheckbox?.checked || isEditingSavedAddress) {
                    this.saveAddress();
                }
                
                this.currentStep = 2;
                this.updateStepDisplay();
                await this.ensureDefaultPaymentMethodSelected();
                this.renderPaymentMethodsList();
                // Reset scroll to top
                window.scrollTo({ top: 0, behavior: 'auto' });
            } else {
                this.setDeliverButtonsLoading(false);
                // Re-enable buttons if validation fails
                this.enableNextStepButtons();
            }
        } else if (this.currentStep === 2) {
            if (!this.paymentMethod) {
                alert('Please select a payment method');
                // Re-enable buttons if payment method not selected
                this.enableNextStepButtons();
                return;
            }
            this.currentStep = 3;
            this.updateStepDisplay();
            this.renderReviewStep();
            this.renderOrderItemsSummary();
            // Reset scroll to top
            window.scrollTo({ top: 0, behavior: 'auto' });
        }
    }

    private enableNextStepButtons(): void {
        const nextStepButtons = this.checkoutPage?.querySelectorAll('[data-next-step]');
        nextStepButtons?.forEach(button => {
            (button as HTMLButtonElement).disabled = false;
        });
    }

    /** Show or hide loading state on "Deliver to this address" buttons (step 1). */
    private setDeliverButtonsLoading(loading: boolean): void {
        const deliverButtons = this.checkoutPage?.querySelectorAll('[data-next-step][data-analytics-event="continue_to_payment"]');
        deliverButtons?.forEach(button => {
            const btn = button as HTMLButtonElement;
            const textEl = btn.querySelector('[data-deliver-button-text]') as HTMLElement;
            const loadingEl = btn.querySelector('[data-deliver-loading-text]') as HTMLElement;
            if (loading) {
                btn.disabled = true;
                if (textEl) textEl.classList.add('hidden');
                if (loadingEl) loadingEl.classList.remove('hidden');
            } else {
                if (textEl) textEl.classList.remove('hidden');
                if (loadingEl) loadingEl.classList.add('hidden');
            }
        });
    }

    private toggleLoadingIndicator(selector: string, loading: boolean): void {
        const el = this.checkoutPage?.querySelector(selector) as HTMLElement | null;
        if (!el) return;
        el.classList.toggle('hidden', !loading);
        el.classList.toggle('flex', loading);
        el.setAttribute('aria-hidden', loading ? 'false' : 'true');
    }

    private setListBusyState(listSelector: string, busy: boolean): void {
        const list = this.checkoutPage?.querySelector(listSelector) as HTMLElement | null;
        if (!list) return;
        list.classList.toggle('opacity-60', busy);
        list.classList.toggle('pointer-events-none', busy);
        list.setAttribute('aria-busy', busy ? 'true' : 'false');
    }

    private beginCheckoutContextSave(
        mode: 'update-delivery-option' | 'update-payment-method' | 'update-prepayment-method'
    ): void {
        this.checkoutContextSavingCount += 1;
        if (mode === 'update-delivery-option') {
            this.toggleLoadingIndicator('[data-delivery-options-loading]', true);
            this.setListBusyState('[data-delivery-options-list]', true);
        } else if (mode === 'update-payment-method') {
            this.toggleLoadingIndicator('[data-payment-methods-loading]', true);
            this.setListBusyState('[data-payment-methods-list]', true);
        } else {
            this.setCodPrepaymentModalBusy(true);
        }
        this.toggleLoadingIndicator('[data-order-summary-loading]', true);
        this.setListBusyState('[data-summary-pricing]', true);
    }

    private endCheckoutContextSave(
        mode: 'update-delivery-option' | 'update-payment-method' | 'update-prepayment-method'
    ): void {
        this.checkoutContextSavingCount = Math.max(0, this.checkoutContextSavingCount - 1);

        if (mode === 'update-delivery-option') {
            this.toggleLoadingIndicator('[data-delivery-options-loading]', false);
            this.setListBusyState('[data-delivery-options-list]', false);
        } else if (mode === 'update-payment-method') {
            this.toggleLoadingIndicator('[data-payment-methods-loading]', false);
            this.setListBusyState('[data-payment-methods-list]', false);
        } else {
            this.setCodPrepaymentModalBusy(false);
        }

        if (this.checkoutContextSavingCount === 0) {
            this.toggleLoadingIndicator('[data-order-summary-loading]', false);
            this.setListBusyState('[data-summary-pricing]', false);
        }
    }

    private handlePrevStep(): void {
        if (this.currentStep > 1) {
            this.currentStep--;
            this.updateStepDisplay();
            // Reset scroll to top
            window.scrollTo({ top: 0, behavior: 'auto' });
        }
    }

    private updateStepDisplay(): void {
        // Update step circles and connectors
        for (let i = 1; i <= 3; i++) {
            const stepCircle = this.checkoutPage?.querySelector(`[data-step-circle="${i}"]`) as HTMLElement;
            const stepNumber = this.checkoutPage?.querySelector(`[data-step-number="${i}"]`) as HTMLElement;
            const stepCheck = this.checkoutPage?.querySelector(`[data-step-check="${i}"]`) as HTMLElement;
            const stepLabel = this.checkoutPage?.querySelector(`[data-step-label="${i}"]`) as HTMLElement;
            const connectorFill = this.checkoutPage?.querySelector(`[data-step-connector-fill="${i}"]`) as HTMLElement;

            if (i < this.currentStep) {
                // Completed
                stepCircle?.classList.remove('bg-background', 'border', 'border-border', 'text-foreground');
                stepCircle?.classList.add('bg-primary', 'text-white', 'shadow-sm');
                stepNumber?.classList.add('hidden');
                stepCheck?.classList.remove('hidden');
                stepLabel?.classList.remove('text-muted');
                stepLabel?.classList.add('text-foreground');
                // Fill connector line
                if (connectorFill) {
                    connectorFill.style.transform = 'scaleX(1)';
                }
            } else if (i === this.currentStep) {
                // Current
                stepCircle?.classList.remove('bg-background', 'border', 'border-border', 'text-foreground');
                stepCircle?.classList.add('bg-primary', 'text-white', 'shadow-sm');
                stepNumber?.classList.remove('hidden');
                stepCheck?.classList.add('hidden');
                stepLabel?.classList.remove('text-muted');
                stepLabel?.classList.add('text-foreground');
                // Don't fill connector for current step
                if (connectorFill) {
                    connectorFill.style.transform = 'scaleX(0)';
                }
            } else {
                // Pending
                stepCircle?.classList.remove('bg-primary', 'text-white', 'shadow-sm');
                stepCircle?.classList.add('bg-background', 'border', 'border-border', 'text-foreground');
                stepNumber?.classList.remove('hidden');
                stepCheck?.classList.add('hidden');
                stepLabel?.classList.remove('text-foreground');
                stepLabel?.classList.add('text-muted');
                // Don't fill connector for pending steps
                if (connectorFill) {
                    connectorFill.style.transform = 'scaleX(0)';
                }
            }
        }

        // Fill connector lines for completed steps
        for (let i = 1; i < this.currentStep; i++) {
            const connectorFill = this.checkoutPage?.querySelector(`[data-step-connector-fill="${i}"]`) as HTMLElement;
            if (connectorFill) {
                connectorFill.style.transform = 'scaleX(1)';
            }
        }

        // Show/hide step content
        for (let i = 1; i <= 3; i++) {
            const stepContent = this.checkoutPage?.querySelector(`[data-step-content="${i}"]`) as HTMLElement;
            if (stepContent) {
                if (i === this.currentStep) {
                    stepContent.classList.remove('hidden');
                } else {
                    stepContent.classList.add('hidden');
                }
            }
        }

        // Update main checkout title: "Review your order" on step 3, "Checkout" otherwise
        const titleEl = this.checkoutPage?.querySelector('[data-checkout-title]') as HTMLElement;
        if (titleEl) {
            titleEl.textContent = this.currentStep === 3 ? 'Review your order' : 'Checkout';
        }

        // Show/hide step buttons in sidebar
        for (let i = 1; i <= 3; i++) {
            const stepButton = this.checkoutPage?.querySelector(`[data-step-${i}-button]`) as HTMLElement;
            if (stepButton) {
                if (i === this.currentStep) {
                    stepButton.classList.remove('hidden');
                } else {
                    stepButton.classList.add('hidden');
                }
            }
        }

        // Order summary section: hidden on step 1 (Delivery Details), visible on steps 2 & 3
        const orderSummarySection = this.checkoutPage?.querySelector('[data-order-summary-section]') as HTMLElement;
        if (orderSummarySection) {
            if (this.currentStep === 1) {
                orderSummarySection.classList.add('hidden');
            } else {
                orderSummarySection.classList.remove('hidden');
            }
        }

        // Whole sidebar (Deliver to this address box, order summary, etc.): hidden on step 1, visible on steps 2 & 3
        const checkoutSidebar = this.checkoutPage?.querySelector('[data-checkout-sidebar]') as HTMLElement;
        if (checkoutSidebar) {
            if (this.currentStep === 1) {
                checkoutSidebar.classList.add('hidden');
            } else {
                checkoutSidebar.classList.remove('hidden');
            }
        }

        // Update Review Order button state when on step 2
        if (this.currentStep === 2) {
            this.updateReviewOrderButton();
        }

        // Update Deliver button state when on step 1
        if (this.currentStep === 1) {
            this.setDeliverButtonsLoading(false);
            this.updateDeliverButtonState();
        }

        // Update order items summary visibility based on step
        this.renderOrderItemsSummary();

        // Refresh pricing sidebar whenever summary is visible (step 2–3); keeps COD row in sync after navigation
        if (this.currentStep >= 2) {
            this.updateOrderSummary();
        } else {
            this.updateExpectedDelivery();
        }
    }

    private async selectPaymentMethod(methodId: string): Promise<void> {
        if (!methodId) return;

        const listEl = this.checkoutPage?.querySelector('[data-payment-methods-list]') as HTMLElement | null;
        if (listEl?.getAttribute('aria-busy') === 'true') return;

        const cartSelected = (this.cart as { selectedPaymentMethodId?: string })?.selectedPaymentMethodId;
        if (this.paymentMethod === methodId && cartSelected === methodId) {
            this.updatePaymentMethodSelectionUI();
            return;
        }

        this.paymentMethod = methodId;
        this.updatePaymentMethodSelectionUI();

        const { ok } = await this.saveCheckoutContext('update-payment-method', methodId);
        if (!ok) {
            this.syncSelectedPaymentMethodFromCart();
            this.updatePaymentMethodSelectionUI();
            this.updateTrustSignals();
            return;
        }

        if (this.currentStep === 2) {
            this.updateReviewOrderButton();
        }

        this.updateTrustSignals();

        if (methodId !== 'upi' && this.showUpiDrawer) {
            this.closeUpiDrawer();
        }
    }

    private isPaymentMethodCod(): boolean {
        return String(this.paymentMethod ?? '').trim().toLowerCase() === 'cod';
    }

    /** Handles plain numbers, strings, and BSON-style `{ $numberDouble }` / `{ $numberDecimal }` from drivers. */
    private coerceExtraChargeNumber(raw: unknown): number {
        if (raw == null || raw === '') return NaN;
        if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
        if (typeof raw === 'string') {
            const n = Number(raw.trim());
            return Number.isFinite(n) ? n : NaN;
        }
        if (typeof raw === 'object' && raw !== null) {
            const o = raw as Record<string, unknown>;
            if ('$numberDouble' in o) return Number(o.$numberDouble);
            if ('$numberInt' in o) return Number(o.$numberInt);
            if ('$numberLong' in o) return Number(o.$numberLong);
            if ('$numberDecimal' in o) return Number(o.$numberDecimal);
        }
        const n = Number(raw);
        return Number.isFinite(n) ? n : NaN;
    }

    /** Payment surcharge from cart-v2 `calculateTotal` (`cart.paymentFee`). */
    private getCartPaymentFee(): number {
        const fee = Number((this.cart as { paymentFee?: number })?.paymentFee ?? 0);
        return Number.isFinite(fee) && fee > 0 ? fee : 0;
    }

    private updateTrustSignals(): void {
        const trustSecureEl = this.checkoutPage?.querySelector('[data-trust-secure]') as HTMLElement | null;
        trustSecureEl?.classList.toggle('hidden', this.isPaymentMethodCod());

        const container = this.checkoutPage?.querySelector('[data-checkout-trust-signals]') as HTMLElement | null;
        if (!container) return;
        const rows = container.firstElementChild?.children;
        const hasVisibleRow = !!rows && Array.from(rows).some((row) => !row.classList.contains('hidden'));
        container.classList.toggle('hidden', !hasVisibleRow);
    }

    /**
     * Build payment method radios from `cart.paymentMethods` (fees and selection come from the server).
     */
    private renderPaymentMethodsList(): void {
        if (!this.checkoutPage) return;

        const listEl = this.checkoutPage.querySelector('[data-payment-methods-list]') as HTMLElement | null;
        const emptyEl = this.checkoutPage.querySelector('[data-payment-methods-empty]') as HTMLElement | null;
        const templateRoot = (
            this.checkoutPage.querySelector(
                '[data-payment-method-template]'
            ) as HTMLTemplateElement | null
        )?.content.firstElementChild;
        if (!listEl || !templateRoot) return;

        const methods = this.sortPaymentMethods(this.paymentMethods);
        const limitedTo =
            (this.cart as { paymentMethodsLimitedTo?: string[] } | null)?.paymentMethodsLimitedTo ?? [];
        const limitActive = isPaymentMethodLimitActive(methods, limitedTo);
        const cartAny = this.cart as {
            selectedPaymentMethodId?: string;
            amountDueNow?: number;
            payOnDeliveryAmount?: number;
        } | null;
        const cartPaymentFee = (this.cart as { paymentFee?: number })?.paymentFee ?? '';
        const renderKey = `${methods.map((m) => {
            const marks = Array.isArray(m.acceptedPayments)
                ? m.acceptedPayments.map((entry: any) => typeof entry === 'string' ? entry : `${entry?.id ?? ''}:${entry?.label ?? ''}`).join(',')
                : '';
            return `${m.id}:${m.extraChargeEnabled}:${m.extraChargeType}:${m.extraChargeValue}:${m.prePaymentEnabled}:${m.prePaymentType}:${m.prePaymentValue}:${m.sortOrder ?? ''}:${m.label ?? ''}:${marks}:${m.name}`;
        }).join('|')}::${cartAny?.selectedPaymentMethodId ?? ''}::${cartPaymentFee}::${cartAny?.amountDueNow ?? ''}::${cartAny?.payOnDeliveryAmount ?? ''}::${limitActive ? limitedTo.join(',') : ''}`;
        if (renderKey === this.lastRenderedPaymentMethodsKey) {
            this.updatePaymentMethodFees();
            this.updatePaymentMethodPrePayments();
            this.updatePaymentMethodSelectionUI();
            return;
        }
        this.lastRenderedPaymentMethodsKey = renderKey;

        listEl.innerHTML = '';
        if (!methods.length) {
            emptyEl?.classList.remove('hidden');
            return;
        }
        emptyEl?.classList.add('hidden');

        this.syncSelectedPaymentMethodFromCart();
        const selectedId = this.paymentMethod;

        methods.forEach((method, index) => {
            const methodId = method.id;
            const displayName = method.displayName || method.name || methodId;
            const isExcluded = limitActive && !limitedTo.includes(methodId);
            const label = templateRoot.cloneNode(true) as HTMLElement;
            const radio = label.querySelector('input[type="radio"]') as HTMLInputElement | null;
            const contentWrap = label.querySelector(
                '[data-payment-method-content]'
            ) as HTMLElement | null;
            const excludedNote = contentWrap?.querySelector(
                '[data-payment-method-excluded-note]'
            ) as HTMLElement | null;
            if (!radio || !contentWrap || !excludedNote) return;

            label.setAttribute('data-payment-method-id', methodId);
            label.setAttribute('data-payment-method-name', displayName);
            if (isExcluded) {
                label.setAttribute('data-payment-method-excluded', 'true');
                label.setAttribute('aria-disabled', 'true');
            }

            radio.value = methodId;
            radio.checked = selectedId === methodId;
            radio.disabled = isExcluded;

            contentWrap.innerHTML = this.buildPaymentMethodInnerHtml(method, {
                recommended: index === 0,
            });

            const feeRow = document.createElement('p');
            feeRow.className = 'mt-1 text-xs font-inter font-medium hidden';
            feeRow.style.color = '#D08A25';
            feeRow.setAttribute('data-payment-method-fee-row', '');
            feeRow.innerHTML = '+ <span data-payment-method-fee-value></span> extra charge';
            contentWrap.appendChild(feeRow);

            if (methodId === 'cod') {
                const prePaymentRow = this.cloneCodPrePaymentRow();
                if (prePaymentRow) {
                    contentWrap.appendChild(prePaymentRow);
                }
            }

            contentWrap.appendChild(excludedNote);
            if (isExcluded) {
                excludedNote.classList.remove('hidden');
            }

            listEl.appendChild(label);

            if (!isExcluded) {
                label.addEventListener('click', () => {
                    void this.selectPaymentMethod(methodId);
                });
                radio.addEventListener('change', () => {
                    if (radio.checked) {
                        void this.selectPaymentMethod(methodId);
                    }
                });
            }
        });

        this.updatePaymentMethodFees();
        this.updatePaymentMethodPrePayments();
        this.updatePaymentMethodSelectionUI();

        if (this.currentStep === 2) {
            this.updateReviewOrderButton();
        }

        if (this.showCodPrepaymentModal) {
            this.syncSelectedPrepaymentMethodFromCart();
            this.updateCodPrepaymentModalAmounts();
            this.renderCodPrepaymentModalMethods();
        }
    }

    private cloneCodPrePaymentRow(): HTMLElement | null {
        const template = this.checkoutPage?.querySelector(
            '[data-cod-prepayment-row-template]'
        ) as HTMLTemplateElement | null;
        const source = template?.content?.firstElementChild;
        if (source) {
            return source.cloneNode(true) as HTMLElement;
        }
        const row = document.createElement('p');
        row.className = 'mt-1 text-xs font-inter font-normal hidden';
        row.setAttribute('data-payment-method-prepayment-row', '');
        row.innerHTML = '<span data-payment-method-prepayment-text></span>';
        return row;
    }

    private isPrePaymentEnabled(method: any): boolean {
        if (!method) return false;
        const v = method.prePaymentEnabled;
        return v === true || v === 'true' || v === 1 || v === '1';
    }

    private getPrePaymentConfigLabel(method: any): string | null {
        if (!method || method.id !== 'cod' || !this.isPrePaymentEnabled(method)) return null;
        const type = method.prePaymentType === 'fixed' ? 'fixed' : 'percentage';
        const value = this.coerceExtraChargeNumber(method.prePaymentValue);
        if (!Number.isFinite(value) || value <= 0) return null;
        if (type === 'percentage') {
            return `${value}% prepayment required at checkout · rest on delivery`;
        }
        return `${getCurrencySymbol()}${value.toFixed(2)} prepayment required at checkout · rest on delivery`;
    }

    private getCartCodPrePaymentAmounts(): { dueNow: number; onDelivery: number } | null {
        if (!this.isPaymentMethodCod() || !this.cart) return null;
        const cartAny = this.cart as { amountDueNow?: number; payOnDeliveryAmount?: number };
        const dueNow = Number(cartAny.amountDueNow);
        const onDelivery = Number(cartAny.payOnDeliveryAmount);
        if (!Number.isFinite(dueNow) || dueNow <= 0) return null;
        return {
            dueNow,
            onDelivery: Number.isFinite(onDelivery) && onDelivery >= 0 ? onDelivery : 0,
        };
    }

    private updatePaymentMethodPrePayments(): void {
        if (!this.checkoutPage) return;
        const codMethod = this.paymentMethods.find((m) => m?.id === 'cod');
        const configLabel = this.getPrePaymentConfigLabel(codMethod);
        const selectedAmounts = this.getCartCodPrePaymentAmounts();

        const buttons = this.checkoutPage.querySelectorAll('[data-payment-method-id]');
        buttons.forEach((button) => {
            const methodId = button.getAttribute('data-payment-method-id');
            if (methodId !== 'cod') return;

            const row = button.querySelector('[data-payment-method-prepayment-row]') as HTMLElement | null;
            const textEl = button.querySelector('[data-payment-method-prepayment-text]') as HTMLElement | null;
            if (!row || !textEl) return;

            let label: string | null = null;
            if (this.paymentMethod === 'cod' && selectedAmounts) {
                label = `Pay ${getCurrencySymbol()}${selectedAmounts.dueNow.toFixed(2)} now · ${getCurrencySymbol()}${selectedAmounts.onDelivery.toFixed(2)} on delivery`;
            } else {
                label = configLabel;
            }

            if (label) {
                row.classList.remove('hidden');
                row.classList.add('text-primary');
                textEl.textContent = label;
            } else {
                row.classList.add('hidden');
                textEl.textContent = '';
            }
        });
    }

    private buildPaymentMethodInnerHtml(
        method: any,
        options?: { recommended?: boolean }
    ): string {
        const id = method.id;
        const isRecommended = options?.recommended === true;
        const recommendedBadge = isRecommended
            ? '<span class="bg-primary text-white text-[10px] font-inter font-medium px-2 py-1 rounded w-fit shrink-0">RECOMMENDED</span>'
            : '';
        const titleRow = (titleHtml: string, wrapperClass = 'mb-2') => `
                <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-1 md:gap-3 ${wrapperClass}">
                    <h3 class="font-inter font-medium text-foreground text-[15px]">${titleHtml}</h3>
                    ${recommendedBadge}
                </div>`;
        const displayName = method.displayName || method.name || id;
        const heading = typeof method.label === 'string' && method.label.trim()
            ? method.label.trim()
            : (id === 'razorpay' ? 'Pay online (UPI, Credit/Debit Card)' : displayName);
        const description = typeof method.description === 'string' && method.description.trim()
            ? `<p class="text-sm text-muted font-inter font-normal">${escapeCheckoutText(method.description.trim())}</p>`
            : '';
        if (id === 'upi') {
            return `
                ${titleRow(escapeCheckoutText('Send money via UPI & inform us to place order'))}
                <p class="text-sm text-muted font-inter font-normal mb-3">
                    <span class="font-semibold text-primary">Note:</span> Order will only be confirmed after we manually verify payment status.
                </p>
                <div class="flex items-center gap-3 flex-wrap">
                    <img src="/public/images/checkout-upi.png" alt="UPI" class="h-8 object-contain" />
                </div>`;
        }
        if (id === 'cod') {
            return titleRow(escapeCheckoutText('Cash on delivery'), 'mt-1');
        }
        const marks = renderAcceptedPaymentMarks(acceptedMarksForMethod(method));
        const marksRow = marks ? `<div class="mt-3">${marks}</div>` : '';
        return `
            ${titleRow(escapeCheckoutText(heading))}
            ${description}
            ${marksRow}`;
    }

    private updatePaymentMethodFees(): void {
        if (!this.checkoutPage) return;
        const selectedId = String(this.paymentMethod ?? '');
        const serverFee = this.getCartPaymentFee();
        const buttons = this.checkoutPage.querySelectorAll('[data-payment-method-id]');
        buttons.forEach((button) => {
            const methodId = button.getAttribute('data-payment-method-id');
            if (!methodId) return;
            const feeRow = button.querySelector('[data-payment-method-fee-row]') as HTMLElement | null;
            const feeValue = button.querySelector('[data-payment-method-fee-value]') as HTMLElement | null;
            if (!feeRow || !feeValue) return;
            const showFee = methodId === selectedId && serverFee > 0;
            if (showFee) {
                feeRow.classList.remove('hidden');
                feeValue.textContent = formatRupee(serverFee);
            } else {
                feeRow.classList.add('hidden');
            }
        });
    }

    private updatePaymentMethodSelectionUI(): void {
        if (!this.checkoutPage) return;
        const paymentMethodButtons = this.checkoutPage.querySelectorAll('[data-payment-method-id]');
        paymentMethodButtons.forEach((button) => {
            const methodId = button.getAttribute('data-payment-method-id');
            if (!methodId) return;

            const isSelected = this.paymentMethod === methodId;
            const radioInput = button.querySelector('input[type="radio"]') as HTMLInputElement | null;

            if (isSelected) {
                button.classList.remove('border-border', 'hover:border-border-strong');
                button.classList.add('border-primary', 'bg-primary/10');
                button.setAttribute('data-selected', 'true');
            } else {
                button.classList.remove('border-primary', 'bg-primary/10');
                button.classList.add('border-border', 'hover:border-border-strong');
                button.removeAttribute('data-selected');
            }

            if (radioInput) {
                radioInput.checked = isSelected;
            }
        });

        if (this.currentStep === 2) {
            this.updateReviewOrderButton();
        }
    }

    private updateReviewOrderButton(): void {
        const reviewOrderButtons = this.checkoutPage?.querySelectorAll('[data-step-2-button] [data-next-step]') as NodeListOf<HTMLElement>;
        if (reviewOrderButtons) {
            const isEnabled = !!this.paymentMethod;
            reviewOrderButtons.forEach(button => {
                if (isEnabled) {
                    button.removeAttribute('disabled');
                    button.classList.remove('disabled:bg-[#E5E7EB]', 'disabled:text-[#6B7280]', 'disabled:cursor-not-allowed', 'disabled:hover:bg-[#E5E7EB]', 'disabled:opacity-60');
                } else {
                    button.setAttribute('disabled', 'true');
                    button.classList.add('disabled:bg-[#E5E7EB]', 'disabled:text-[#6B7280]', 'disabled:cursor-not-allowed', 'disabled:hover:bg-[#E5E7EB]', 'disabled:opacity-60');
                }
            });
        }
    }

    private renderReviewStep(): void {
        // Delivery summary
        const deliverySummary = this.checkoutPage?.querySelector('[data-delivery-summary]') as HTMLElement;
        if (deliverySummary) {
            deliverySummary.innerHTML = `
                <p class="font-medium font-inter text-[15px] lg:text-[16px] text-foreground mb-1">${this.deliveryForm.name}</p>
                <p class="font-inter font-normal text-[13px] lg:text-[14px] text-foreground">${this.deliveryForm.address}</p>
                <p class="font-inter font-normal text-[13px] lg:text-[14px] text-foreground">${this.deliveryForm.city}, ${this.getStateValue()}</p>
                <p class="font-inter font-normal text-[13px] lg:text-[14px] text-foreground">${this.deliveryForm.country} - ${this.deliveryForm.pinCode}</p>
                <p class="mt-2 font-inter font-normal text-[13px] lg:text-[14px] text-foreground">Phone: ${this.deliveryForm.phonePrefix} ${this.deliveryForm.phone}</p>
                ${this.isSecondaryPhoneEnabled() && this.getFormattedSecondaryPhone() ? `<p class="font-inter font-normal text-[13px] lg:text-[14px] text-foreground">Alt. Phone: ${this.escapeHtml(this.getFormattedSecondaryPhone())}</p>` : ''}
                ${this.deliveryForm.email?.trim() ? `<p class="font-inter font-normal text-[13px] lg:text-[14px] text-foreground">Email: ${this.deliveryForm.email}</p>` : ''}
            `;
        }

        // Order items
        const reviewItems = this.checkoutPage?.querySelector('[data-review-items]') as HTMLElement;
        if (reviewItems && this.cart) {
            reviewItems.innerHTML = '';
            this.cart.items.forEach((item: any) => {
                const isDigital = item.normalizedProduct?.isDigital === true;
                const itemElement = document.createElement('div');
                itemElement.className = 'flex gap-4 pb-4 border-b border-gray-100 last:border-0';
                itemElement.innerHTML = `
                    <div class="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center">
                        ${item.image ? `<img src="${(window as any).__getAssetUrl(this.cart.siteId, item.image)}" alt="${item.name}" class="w-full h-full object-cover rounded-lg" />` : '<i class="fas fa-image text-gray-400"></i>'}
                    </div>
                    <div class="flex-1">
                        <div class="flex items-center gap-2 flex-wrap mb-1">
                            <h4 class="font-semibold text-foreground">${item.name}</h4>
                            ${isDigital ? '<span class="bg-[#2563EB] text-white text-[10px] px-2 py-0.5 font-semibold uppercase tracking-wide font-ibm-plex-sans">DIGITAL</span>' : ''}
                        </div>
                        ${item.extras?.optionTitle ? `<p class="text-sm text-gray-600 mb-1">Variant: ${item.extras.optionTitle}</p>` : ''}
                        <div class="flex items-center justify-between mt-2">
                            <span class="text-sm text-gray-600">Quantity: ${item.quantity}</span>
                            <span class="font-semibold text-black">${formatRupee(getCartItemLineTotal(item))}</span>
                        </div>
                    </div>
                `;
                reviewItems.appendChild(itemElement);
            });
        }

        // Payment summary - method name + COD fee line (sidebar uses same fee helpers)
        const paymentSummary = this.checkoutPage?.querySelector('[data-payment-summary]') as HTMLElement;
        if (paymentSummary) {
            let paymentMethodName = 'Unknown';

            const paymentMethodButton = this.checkoutPage?.querySelector(
                `[data-payment-method-id="${this.paymentMethod}"]`
            ) as HTMLElement;
            if (paymentMethodButton) {
                const nameFromButton = paymentMethodButton.getAttribute('data-payment-method-name');
                if (nameFromButton) {
                    paymentMethodName = nameFromButton;
                } else {
                    const nameEl = paymentMethodButton.querySelector('.font-semibold.text-black');
                    if (nameEl) {
                        paymentMethodName = nameEl.textContent?.trim() || 'Unknown';
                    }
                }
            }

            if (paymentMethodName === 'Unknown' && this.paymentMethods.length > 0) {
                const selectedMethod = this.paymentMethods.find(m => m.id === this.paymentMethod);
                if (selectedMethod) {
                    paymentMethodName = selectedMethod.displayName || selectedMethod.name || 'Unknown';
                }
            }

            paymentSummary.replaceChildren();
            const nameP = document.createElement('p');
            nameP.className = 'font-medium font-inter text-[15px] lg:text-[16px] text-foreground';
            nameP.textContent = paymentMethodName;
            paymentSummary.appendChild(nameP);

            const reviewExtra = this.getCartPaymentFee();
            if (reviewExtra > 0) {
                const feeP = document.createElement('p');
                feeP.className = 'mt-1 font-inter text-[12px] lg:text-[13px] font-medium leading-snug';
                feeP.style.color = '#D08A25';
                feeP.textContent = `+ ${getCurrencySymbol()}${reviewExtra.toFixed(2)} extra charge · included in order total`;
                paymentSummary.appendChild(feeP);
            }

            const prePaymentAmounts = this.getCartCodPrePaymentAmounts();
            if (prePaymentAmounts) {
                const preP = document.createElement('p');
                preP.className = 'mt-1 font-inter text-[12px] lg:text-[13px] font-normal leading-snug text-primary';
                preP.textContent = `Pay ${getCurrencySymbol()}${prePaymentAmounts.dueNow.toFixed(2)} online now · ${getCurrencySymbol()}${prePaymentAmounts.onDelivery.toFixed(2)} on delivery`;
                paymentSummary.appendChild(preP);
            }
        }
    }

    private updateOrderSummary(): void {
        if (!this.cart) return;

        const subtotalEl = this.checkoutPage?.querySelector('[data-summary-subtotal]') as HTMLElement;
        const discountRowEl = this.checkoutPage?.querySelector('[data-summary-discount-row]') as HTMLElement | null;
        const discountEl = this.checkoutPage?.querySelector('[data-summary-discount]') as HTMLElement | null;
        const shippingEl = this.checkoutPage?.querySelector('[data-summary-shipping]') as HTMLElement;
        const handlingFeeRowEl = this.checkoutPage?.querySelector('[data-summary-handling-fee-row]') as HTMLElement | null;
        const handlingFeeEl = this.checkoutPage?.querySelector('[data-summary-handling-fee]') as HTMLElement | null;
        const taxEl = this.checkoutPage?.querySelector('[data-summary-tax]') as HTMLElement;
        const codExtraRowEls = this.checkoutPage?.querySelectorAll('[data-summary-cod-extra-row]') ?? [];
        const codExtraEls = this.checkoutPage?.querySelectorAll('[data-summary-cod-extra]') ?? [];
        const codExtraLabelEls = this.checkoutPage?.querySelectorAll('[data-summary-cod-extra-label]') ?? [];
        const totalEl = this.checkoutPage?.querySelector('[data-summary-total]') as HTMLElement;

        const subtotal = Number(this.cart.subtotal) || 0;
        const totalTax = Number(this.cart.totalTax) || 0;
        const handlingFee = Number(this.cart.handlingFee) || 0;
        const rawDiscount = Number((this.cart as { discount?: number }).discount ?? 0);
        const hasDiscount = rawDiscount > 0.001;

        if (subtotalEl) subtotalEl.textContent = `${getCurrencySymbol()}${subtotal.toFixed(2)}`;
        if (taxEl) taxEl.textContent = `${getCurrencySymbol()}${totalTax.toFixed(2)}`;

        if (shippingEl) {
            if (this.cart.deliveryFee === 0) {
                shippingEl.textContent = 'FREE';
                shippingEl.classList.add('text-green-600');
            } else {
                shippingEl.textContent = `${getCurrencySymbol()}${this.cart.deliveryFee.toFixed(2)}`;
                shippingEl.classList.remove('text-green-600');
            }
        }

        if (handlingFeeRowEl && handlingFeeEl) {
            if (handlingFee > 0) {
                handlingFeeRowEl.classList.remove('hidden');
                handlingFeeEl.textContent = `${getCurrencySymbol()}${handlingFee.toFixed(2)}`;

                const notes = this.cart.handlingFeeNotes as Array<{
                    name: string;
                    amount: number;
                    note: string;
                }>;
                const tipList = handlingFeeRowEl.querySelector('[data-handling-fee-tip-list]') as HTMLElement;
                const tipQ = handlingFeeRowEl.querySelector('[data-handling-fee-tip-q]') as HTMLElement;
                const itemTemplate = handlingFeeRowEl.querySelector(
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
                        `${getCurrencySymbol()}${Number(entry.amount).toFixed(2)}`;
                    tipList.appendChild(row);
                }
                tipQ.classList.remove('hidden');
            } else {
                handlingFeeRowEl.classList.add('hidden');
            }
        }

        if (discountRowEl && discountEl) {
            if (hasDiscount) {
                discountRowEl.classList.remove('hidden');
                discountEl.textContent = `−${getCurrencySymbol()}${rawDiscount.toFixed(2)}`;
            } else {
                discountRowEl.classList.add('hidden');
                discountEl.textContent = formatRupee(0);
            }
        }

        const rawSavings = Number((this.cart as { savings?: number }).savings ?? 0);
        const hasSavings = Number.isFinite(rawSavings) && rawSavings > 0.001;
        const savingsBanner = this.checkoutPage?.querySelector('[data-cart-savings-banner]') as HTMLElement | null;
        const savingsEl = this.checkoutPage?.querySelector('[data-cart-savings]') as HTMLElement | null;
        if (savingsBanner && savingsEl) {
            if (hasSavings) {
                savingsEl.textContent = `${getCurrencySymbol()}${rawSavings.toFixed(2)}`;
                savingsBanner.classList.remove('hidden');
            } else {
                savingsBanner.classList.add('hidden');
            }
        }

        this.updateFreeShippingMessage();
        this.updateExpectedDelivery();

        const selectedExtra = this.getCartPaymentFee();
        const showExtraRow = selectedExtra > 0;
        const displayTotal = Number(this.cart.totalWithTax) || 0;

        codExtraLabelEls.forEach((node) => {
            const el = node as HTMLElement;
            el.textContent = 'Payment Method Fee';
        });

        codExtraRowEls.forEach((row) => {
            if (showExtraRow) {
                row.classList.remove('hidden');
            } else {
                row.classList.add('hidden');
            }
        });
        codExtraEls.forEach((node) => {
            const el = node as HTMLElement;
            el.textContent = showExtraRow ? `${getCurrencySymbol()}${selectedExtra.toFixed(2)}` : formatRupee(0);
        });

        if (totalEl) totalEl.textContent = `${getCurrencySymbol()}${displayTotal.toFixed(2)}`;

        const prePaymentAmounts = this.getCartCodPrePaymentAmounts();
        const prePaymentBlocks = this.checkoutPage?.querySelectorAll('[data-summary-prepayment-block]') ?? [];
        const dueNowEls = this.checkoutPage?.querySelectorAll('[data-summary-amount-due-now]') ?? [];
        const payOnDeliveryEls = this.checkoutPage?.querySelectorAll('[data-summary-pay-on-delivery]') ?? [];

        prePaymentBlocks.forEach((block) => {
            if (prePaymentAmounts) {
                block.classList.remove('hidden');
            } else {
                block.classList.add('hidden');
            }
        });
        dueNowEls.forEach((node) => {
            const el = node as HTMLElement;
            el.textContent = prePaymentAmounts ? `${getCurrencySymbol()}${prePaymentAmounts.dueNow.toFixed(2)}` : formatRupee(0);
        });
        payOnDeliveryEls.forEach((node) => {
            const el = node as HTMLElement;
            el.textContent = prePaymentAmounts ? `${getCurrencySymbol()}${prePaymentAmounts.onDelivery.toFixed(2)}` : formatRupee(0);
        });

        this.updatePaymentMethodPrePayments();

        // Free shipping applied (show only when backend confirms free-shipping rule matched)
        const freeShippingEl = this.checkoutPage?.querySelector('[data-free-shipping-applied]') as HTMLElement | null;
        if (freeShippingEl) {
            if (this.cart?.freeShippingApplied === true) {
                freeShippingEl.classList.remove('hidden');
            } else {
                freeShippingEl.classList.add('hidden');
            }
        }
        this.updateTrustSignals();

        // Expected delivery date below "Deliver to this address" (from selected deliveryOptionsWithFees entry)
        const expectedDateEls = this.checkoutPage?.querySelectorAll('[data-expected-delivery-date]');
        const selectedDeliveryOption = this.getSelectedDeliveryOptionFromCart();
        const dateStr =
            typeof selectedDeliveryOption?.expectedDeliveryDate === 'string'
                ? selectedDeliveryOption.expectedDeliveryDate.trim()
                : '';
        if (expectedDateEls) {
            expectedDateEls.forEach((el) => {
                const p = el as HTMLElement;
                if (dateStr) {
                    let formatted = dateStr;
                    const d = new Date(dateStr + 'T12:00:00');
                    if (!isNaN(d.getTime())) {
                        formatted = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                    }
                    const today = new Date().toISOString().slice(0, 10);
                    const deliveryText = dateStr === today ? 'Today' : formatted;
                    p.textContent = `Expected delivery: ${deliveryText}`;
                    p.classList.remove('hidden');
                } else {
                    p.textContent = '';
                    p.classList.add('hidden');
                }
            });
        }

        // Order items summary - show detailed product info on step 3
        this.renderOrderItemsSummary();

        this.renderDeliveryOptions();
        this.updatePaymentMethodFees();

        // Hide "Choose delivery method" for single international option (no choice)
        // or when all cart items are digital (no shipping)
        const deliveryMethodSection = this.checkoutPage?.querySelector('[data-delivery-method-section]') as HTMLElement | null;
        const deliveryOptions = this.cart?.deliveryOptionsWithFees as Array<{ id?: string }> | undefined;
        const isSingleInternational =
            Array.isArray(deliveryOptions) &&
            deliveryOptions.length === 1 &&
            deliveryOptions[0]?.id === 'international';
        const items = this.cart?.items ?? [];
        const isAllDigital =
            items.length > 0 &&
            items.every((item: any) => item.normalizedProduct?.isDigital === true);
        if (deliveryMethodSection) {
            deliveryMethodSection.classList.toggle('hidden', isSingleInternational || isAllDigital);
        }

        this.syncCouponAppliedUI();
    }

    private updateFreeShippingMessage(): void {
        const messageEl = this.checkoutPage?.querySelector('[data-free-shipping-message]') as HTMLElement | null;
        if (!messageEl) return;

        const remaining = Number((this.cart as { amountToFreeDelivery?: number } | null)?.amountToFreeDelivery ?? 0);
        const threshold = Number((this.cart as { freeDeliveryMinOrderValue?: number } | null)?.freeDeliveryMinOrderValue ?? 0);
        const hasOffer = !!this.cart && Number.isFinite(threshold) && threshold > 0;
        const safeRemaining = hasOffer && Number.isFinite(remaining) && remaining > 0 ? remaining : 0;
        const isEligible = hasOffer && safeRemaining <= 0;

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
        const box = this.checkoutPage?.querySelector('[data-expected-delivery]') as HTMLElement | null;
        if (!box) return;

        const expected = this.cart?.expectedDelivery;
        const nextDispatchTime = expected?.nextDispatchTime;
        const onTimerStep = this.currentStep === 2 || this.currentStep === 3;
        if (!onTimerStep || !expected?.shouldTimerRun || !nextDispatchTime) {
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

    private syncCouponAppliedUI(): void {
        if (!this.checkoutPage || !this.cart) return;
        const sections = this.checkoutPage.querySelectorAll('[data-coupon-section]');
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
                this.clearCouponApplyError(section);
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

    private clearCouponApplyError(section?: Element | null): void {
        if (!this.checkoutPage) return;
        const roots = section ? [section] : [...this.checkoutPage.querySelectorAll('[data-coupon-section]')];
        for (const root of roots) {
            const el = root.querySelector('[data-coupon-error]') as HTMLElement | null;
            if (!el) continue;
            el.textContent = '';
            el.classList.add('hidden');
            el.style.removeProperty('display');
            el.style.removeProperty('color');
            el.style.removeProperty('font-size');
            el.style.removeProperty('margin-top');
        }
    }

    /**
     * Prefer `[data-coupon-error]` from the template; if missing (cached HTML), insert one after the input row.
     */
    private getOrCreateCouponErrorEl(section: Element | null | undefined): HTMLElement | null {
        if (!this.checkoutPage) return null;
        const sec =
            (section instanceof Element ? section : null) ??
            this.checkoutPage.querySelector('[data-coupon-section]');
        if (!sec) {
            return this.checkoutPage.querySelector('[data-coupon-error]') as HTMLElement | null;
        }
        let el = sec.querySelector('[data-coupon-error]') as HTMLElement | null;
        if (el) return el;
        const row = sec.querySelector('[data-coupon-input-row]');
        if (!row?.parentElement) {
            return this.checkoutPage.querySelector('[data-coupon-error]') as HTMLElement | null;
        }
        el = document.createElement('p');
        el.setAttribute('data-coupon-error', '');
        el.setAttribute('role', 'alert');
        el.setAttribute('aria-live', 'polite');
        el.className = 'mt-1.5 text-[12px] font-inter font-normal leading-snug text-red-600';
        row.insertAdjacentElement('afterend', el);
        return el;
    }

    private setCouponApplyError(section: Element | null | undefined, message: string): void {
        if (!this.checkoutPage) return;
        const el = this.getOrCreateCouponErrorEl(section);
        if (!el) return;
        el.textContent = message;
        el.classList.remove('hidden');
        // Inline !important so the message shows even if Tailwind `hidden` uses display:none !important
        el.style.setProperty('display', 'block', 'important');
        el.style.setProperty('color', '#dc2626', 'important');
        el.style.setProperty('font-size', '12px', 'important');
        el.style.setProperty('margin-top', '6px', 'important');
        el.style.setProperty('line-height', '1.35', 'important');
    }

    private async handleCouponApply(section?: Element | null): Promise<void> {
        if (!this.checkoutPage) return;
        const scope = section ?? this.checkoutPage;
        const input = scope.querySelector('[data-coupon-code-input]') as HTMLInputElement | null;
        const rawCode = String(input?.value ?? '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
        if (!rawCode) {
            this.setCouponApplyError(section ?? null, 'Please enter a coupon code.');
            return;
        }

        this.clearCouponApplyError(section);

        const cartId =
            getCartIdFromQuery() ||
            getCartId() ||
            (this.cart?._id != null ? String(this.cart._id) : '');
        if (!cartId) {
            this.setCouponApplyError(section ?? null, 'Cart not found.');
            return;
        }

        const buttons = this.checkoutPage.querySelectorAll('[data-coupon-apply-button]');
        buttons.forEach((b) => {
            (b as HTMLButtonElement).disabled = true;
        });

        try {
            const couponPayload: Record<string, string> = { code: rawCode, cartId };
            const pin = String(this.deliveryForm?.pinCode ?? '').trim();
            const country = String(this.deliveryForm?.country ?? 'IN').trim();
            if (pin) couponPayload.pincode = pin;
            if (country) couponPayload.country = country;
            if (this.selectedDeliveryOptionId) {
                couponPayload.deliveryOptionId = this.selectedDeliveryOptionId;
            }
            const res = await fetch(CHECKOUT_API.couponApply, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(couponPayload),
            });
            const data = (await res.json().catch(() => ({}))) as {
                error?: string;
                cart?: { coupons?: AppliedCouponInfo[] };
                coupon?: { code?: string };
            };
            if (!res.ok) {
                this.setCouponApplyError(
                    section ?? null,
                    typeof data?.error === 'string' ? data.error : 'Could not apply coupon.'
                );
                return;
            }
            this.clearCouponApplyError(section);
            if (data?.cart && typeof data.cart === 'object') {
                this.cart = data.cart as typeof this.cart;
            }
            this.appliedCouponCode = getPrimaryAppliedCouponCode(
                data?.cart ?? this.cart,
                typeof data?.coupon?.code === 'string' && data.coupon.code.trim() ? data.coupon.code.trim() : rawCode
            );
            this.syncCouponAppliedUI();
            await this.refreshCartWithPincode(this.deliveryForm.pinCode, this.deliveryForm.country);
        } catch (e) {
            console.error(e);
            this.setCouponApplyError(section ?? null, 'Could not apply coupon. Please try again.');
        } finally {
            buttons.forEach((b) => {
                (b as HTMLButtonElement).disabled = false;
            });
        }
    }

    private async handleCouponRemove(): Promise<void> {
        if (!this.checkoutPage) return;

        const cartId =
            getCartIdFromQuery() ||
            getCartId() ||
            (this.cart?._id != null ? String(this.cart._id) : '');
        if (!cartId) {
            window.alert('Cart not found.');
            return;
        }

        const code = normalizeCouponCode(getPrimaryAppliedCouponCode(this.cart, this.appliedCouponCode));
        if (!code) {
            window.alert('No coupon to remove.');
            return;
        }

        const removeButtons = this.checkoutPage.querySelectorAll('[data-coupon-remove-button]');
        removeButtons.forEach((b) => {
            (b as HTMLButtonElement).disabled = true;
        });

        try {
            const res = await fetch(CHECKOUT_API.couponRemove, {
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
                this.cart = data.cart as typeof this.cart;
            }
            this.appliedCouponCode = '';
            this.syncSelectedPaymentMethodFromCart();
            this.syncPaymentMethodsFromCart();
            this.renderPaymentMethodsList();
            this.updateOrderSummary();
            this.syncCouponAppliedUI();
        } catch (e) {
            console.error(e);
            window.alert('Could not remove coupon. Please try again.');
        } finally {
            removeButtons.forEach((b) => {
                (b as HTMLButtonElement).disabled = false;
            });
        }
    }

    /**
     * Build delivery method radios from `cart.deliveryOptionsWithFees` (fees and selection come from the server).
     */
    private renderDeliveryOptions(): void {
        if (!this.checkoutPage) return;

        const listEl = this.checkoutPage.querySelector('[data-delivery-options-list]') as HTMLElement | null;
        const emptyEl = this.checkoutPage.querySelector('[data-delivery-options-empty]') as HTMLElement | null;
        const template = this.checkoutPage.querySelector('[data-delivery-option-template]') as HTMLTemplateElement | null;
        if (!listEl) return;

        const options = (this.cart?.deliveryOptionsWithFees ?? []) as Array<{
            id: string;
            title?: string;
            description?: string;
            deliveryFee?: number;
            expectedDeliveryDate?: string;
        }>;

        const renderKey = `${options.map((o) => `${o.id}:${o.deliveryFee}:${o.title}`).join('|')}::${(this.cart as { selectedDeliveryOptionId?: string })?.selectedDeliveryOptionId ?? ''}`;
        if (renderKey === this.lastRenderedDeliveryOptionsKey) {
            this.updateDeliveryOptionsFees();
            this.updateDeliveryOptionSelectionUI();
            return;
        }
        this.lastRenderedDeliveryOptionsKey = renderKey;

        listEl.innerHTML = '';
        if (!options.length) {
            emptyEl?.classList.remove('hidden');
            return;
        }
        emptyEl?.classList.add('hidden');

        this.syncSelectedDeliveryOptionFromCart();
        const selectedId = this.selectedDeliveryOptionId;

        options.forEach((opt, index) => {
            const optId = opt.id || `opt_${index}`;
            const block = (template?.content.firstElementChild?.cloneNode(true) as HTMLElement) ?? document.createElement('label');
            block.setAttribute('data-delivery-option-id', optId);

            const radio = block.querySelector('input[name="deliveryOption"]') as HTMLInputElement | null;
            if (radio) {
                radio.value = optId;
                radio.checked = selectedId ? optId === selectedId : index === 0;
            }

            const titleEl = block.querySelector('[data-delivery-option-title]') as HTMLElement | null;
            if (titleEl) {
                titleEl.textContent = opt.title || 'Delivery';
            }

            const descEl = block.querySelector('[data-delivery-option-description]') as HTMLElement | null;
            if (descEl) {
                const desc = typeof opt.description === 'string' ? opt.description.trim() : '';
                if (desc) {
                    descEl.textContent = desc;
                    descEl.classList.remove('hidden');
                } else {
                    descEl.textContent = '';
                    descEl.classList.add('hidden');
                }
            }

            listEl.appendChild(block);
        });

        this.updateDeliveryOptionsFees();
        this.updateDeliveryOptionSelectionUI();
    }

    /**
     * When cart has deliveryOptionsWithFees, update each option's fee in the DOM.
     */
    private updateDeliveryOptionsFees(): void {
        if (!this.checkoutPage) return;

        const options = this.cart?.deliveryOptionsWithFees;
        const feeById = new Map<string, { fee: number; expectedDeliveryDate?: string }>();
        if (options && Array.isArray(options)) {
            for (const option of options) {
                if (!option || typeof option.id !== 'string') continue;
                const fee = typeof option.deliveryFee === 'number' ? option.deliveryFee : 0;
                feeById.set(option.id, { fee, expectedDeliveryDate: option.expectedDeliveryDate });
            }
        }

        const blocks = this.checkoutPage.querySelectorAll('[data-delivery-option-id]') as NodeListOf<HTMLElement>;
        blocks.forEach((block) => {
            const id = block.getAttribute('data-delivery-option-id');
            const feeEl = block.querySelector('[data-delivery-option-fee]') as HTMLElement | null;
            const dashEl = block.querySelector('[data-delivery-option-dash]') as HTMLElement | null;
            if (!feeEl || !id) return;

            const entry = feeById.get(id);
            if (entry === undefined) {
                feeEl.textContent = '';
                dashEl?.classList.add('hidden');
            } else {
                feeEl.textContent = entry.fee === 0 ? 'FREE' : `${getCurrencySymbol()}${entry.fee.toFixed(2)}`;
                dashEl?.classList.remove('hidden');
            }

            const dateEl = block.querySelector('[data-delivery-option-date]') as HTMLElement | null;
            if (dateEl) {
                const dateStr = entry?.expectedDeliveryDate;
                if (dateStr) {
                    const d = new Date(dateStr + 'T12:00:00');
                    const formatted = isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                    dateEl.textContent = `Expected delivery: ${formatted}`;
                    dateEl.classList.remove('hidden');
                } else {
                    dateEl.textContent = '';
                    dateEl.classList.add('hidden');
                }
            }
        });
    }

    private updateDeliveryOptionSelectionUI(): void {
        if (!this.checkoutPage) return;
        const selectedRadio = this.checkoutPage.querySelector('input[name="deliveryOption"]:checked') as HTMLInputElement | null;
        const selectedId = selectedRadio?.value || this.selectedDeliveryOptionId;
        const optionBlocks = this.checkoutPage.querySelectorAll('[data-delivery-option-id]') as NodeListOf<HTMLElement>;

        optionBlocks.forEach((block) => {
            const blockId = block.getAttribute('data-delivery-option-id');
            const isSelected = Boolean(selectedId) && blockId === selectedId;

            if (isSelected) {
                block.classList.remove('border-border', 'hover:border-border-strong');
                block.classList.add('border-primary', 'bg-primary/10');
                block.setAttribute('data-selected', 'true');
            } else {
                block.classList.remove('border-primary', 'bg-primary/10');
                block.classList.add('border-border', 'hover:border-border-strong');
                block.removeAttribute('data-selected');
            }
        });
    }

    private isUnavailableCatalogLine(item: any): boolean {
        return item?.productDeleted === true || item?.productUnavailable === true;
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
        if (this.isUnavailableCatalogLine(item) && !messages.some((m) => m.includes('no longer available'))) {
            messages.push('This item is no longer available.');
        }
        return messages.join(' ');
    }

    private renderOrderItemsSummary(): void {
        const itemsSummary = this.checkoutPage?.querySelector('[data-order-items-summary]') as HTMLElement;
        const itemsSummaryContainer = this.checkoutPage?.querySelector('[data-order-items-summary-step3]') as HTMLElement;
        const itemTemplate = this.checkoutPage?.querySelector('[data-order-item-template]') as HTMLTemplateElement | null;
        
        if (!itemsSummary || !this.cart || !this.cart.items) return;

        itemsSummary.innerHTML = '';
        this.cart.items.forEach((item: any, index: number) => {
            const itemEl = (itemTemplate?.content.firstElementChild?.cloneNode(true) as HTMLElement | null)
                || document.createElement('div');
            if (!itemEl.className) {
                itemEl.className = 'flex items-start gap-3 mb-4 pb-4 border-b border-border last:border-0 last:pb-0 last:mb-0';
            }
            
            // Get image URL
            const imageUrl = item.image 
                ? (window as any).__getAssetUrl(this.cart.siteId, item.image)
                : null;
            
            // Check if item has customization
            const hasCustomisation = item.extras?.customisation && item.extras.customisation.trim();
            const customisationText = hasCustomisation ? item.extras.customisation.trim() : '';
            
            // Generate unique ID for this item's tooltip
            const tooltipId = `customisation-tooltip-${index}`;

            const imageContainer = itemEl.querySelector('[data-item-image]') as HTMLElement | null;
            const itemNameEl = itemEl.querySelector('[data-item-name]') as HTMLElement | null;
            const itemDigitalBadge = itemEl.querySelector('[data-item-digital-badge]') as HTMLElement | null;
            const itemPriceEl = itemEl.querySelector('[data-item-price]') as HTMLElement | null;
            const itemQtyEl = itemEl.querySelector('[data-item-qty]') as HTMLElement | null;
            const lineAlertsEl = itemEl.querySelector('[data-item-line-alerts]') as HTMLElement | null;
            const customisationWrap = itemEl.querySelector('[data-customisation-wrap]') as HTMLElement | null;
            const trigger = itemEl.querySelector('[data-tooltip-trigger]') as HTMLElement | null;
            const tooltip = itemEl.querySelector('[data-customisation-tooltip]') as HTMLElement | null;
            const tooltipText = itemEl.querySelector('[data-customisation-text]') as HTMLElement | null;

            if (imageContainer) {
                imageContainer.innerHTML = '';
                if (imageUrl) {
                    const img = document.createElement('img');
                    img.src = imageUrl;
                    img.alt = item.name;
                    img.className = 'w-full h-full object-cover';
                    imageContainer.appendChild(img);
                } else {
                    imageContainer.innerHTML = '<i class="fas fa-image text-muted text-xl"></i>';
                }
            }

            if (itemNameEl) itemNameEl.textContent = item.name;
            if (itemPriceEl) itemPriceEl.textContent = formatRupee(getCartItemLineTotal(item));
            const isDigital = item.normalizedProduct?.isDigital === true;
            if (itemDigitalBadge) {
                itemDigitalBadge.classList.toggle('hidden', !isDigital);
            }
            if (itemQtyEl) {
                itemQtyEl.classList.remove('hidden');
                itemQtyEl.textContent = `Qty: ${item.quantity}`;
            }

            if (lineAlertsEl) {
                const lineMessage = this.buildLineAlertMessage(item);
                if (lineMessage) {
                    lineAlertsEl.textContent = lineMessage;
                    lineAlertsEl.classList.remove('hidden');
                } else {
                    lineAlertsEl.textContent = '';
                    lineAlertsEl.classList.add('hidden');
                }
            }

            if (hasCustomisation) {
                customisationWrap?.classList.remove('hidden');
                if (trigger) trigger.setAttribute('data-tooltip-trigger', tooltipId);
                if (tooltip) tooltip.id = tooltipId;
                if (tooltipText) tooltipText.textContent = customisationText;
            } else {
                customisationWrap?.classList.add('hidden');
            }
            itemsSummary.appendChild(itemEl);
            
            // Setup tooltip interactions if customization exists
            if (hasCustomisation) {
                if (trigger && tooltip) {
                    let hideTimeout: number | null = null;
                    let isTooltipInBody = false;
                    
                    const updateTooltipPosition = () => {
                        const triggerRect = trigger.getBoundingClientRect();
                        const padding = 8;
                        const halfWidth = tooltip.offsetWidth / 2;
                        const left = Math.min(
                            Math.max(triggerRect.left + triggerRect.width / 2, padding + halfWidth),
                            window.innerWidth - padding - halfWidth
                        );

                        tooltip.style.left = `${left}px`;
                        tooltip.style.top = `${triggerRect.top - 12}px`;
                        tooltip.style.transform = 'translate(-50%, -100%)';
                    };
                    
                    const showTooltip = () => {
                        if (hideTimeout) {
                            clearTimeout(hideTimeout);
                            hideTimeout = null;
                        }
                        
                        // Move tooltip to body if not already there
                        if (!isTooltipInBody) {
                            document.body.appendChild(tooltip);
                            isTooltipInBody = true;
                        }
                        
                        tooltip.classList.remove('hidden');
                        updateTooltipPosition();
                        tooltip.classList.remove('opacity-0');
                        tooltip.classList.add('opacity-100');
                    };
                    
                    const hideTooltip = () => {
                        tooltip.classList.remove('opacity-100');
                        tooltip.classList.add('opacity-0');
                        setTimeout(() => {
                            tooltip.classList.add('hidden');
                            // Move tooltip back to original parent when hidden
                            if (isTooltipInBody) {
                                const parentDiv = trigger.closest('.relative') || trigger.parentElement;
                                if (parentDiv) {
                                    parentDiv.appendChild(tooltip);
                                }
                                isTooltipInBody = false;
                            }
                        }, 200);
                    };
                    
                    // Update position on scroll/resize
                    const handlePositionUpdate = () => {
                        if (!tooltip.classList.contains('hidden')) {
                            updateTooltipPosition();
                        }
                    };
                    
                    window.addEventListener('scroll', handlePositionUpdate, true);
                    window.addEventListener('resize', handlePositionUpdate);
                    
                    // Show on hover
                    trigger.addEventListener('mouseenter', showTooltip);
                    
                    trigger.addEventListener('mouseleave', () => {
                        // Small delay before hiding to allow moving to tooltip
                        hideTimeout = window.setTimeout(hideTooltip, 200);
                    });
                    
                    // Keep tooltip visible when hovering over it
                    tooltip.addEventListener('mouseenter', showTooltip);
                    
                    tooltip.addEventListener('mouseleave', hideTooltip);
                    
                    // Toggle on click (for mobile/touch devices)
                    trigger.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const isHidden = tooltip.classList.contains('hidden');
                        // Close all other tooltips first
                        const allTooltips = itemsSummary.querySelectorAll('.customisation-tooltip');
                        allTooltips.forEach((t) => {
                            t.classList.remove('opacity-100');
                            t.classList.add('opacity-0', 'hidden');
                        });
                        // Toggle this tooltip
                        if (isHidden) {
                            showTooltip();
                        } else {
                            hideTooltip();
                        }
                    });
                }
            }
        });

        // Show/hide the container based on current step
        if (itemsSummaryContainer) {
            if (this.currentStep >= 2) {
                itemsSummaryContainer.classList.remove('hidden');
            } else {
                itemsSummaryContainer.classList.add('hidden');
            }
        }
        
        // Add global click handler to close tooltips when clicking outside (only once)
        if (!(this as any).tooltipClickHandlerAdded) {
            document.addEventListener('click', (e) => {
                const target = e.target as HTMLElement;
                // Check if click is outside any tooltip or trigger
                if (!target.closest('.customisation-tooltip') && !target.closest('.customisation-indicator')) {
                    const allTooltips = this.checkoutPage?.querySelectorAll('.customisation-tooltip');
                    allTooltips?.forEach((tooltip) => {
                        const tooltipEl = tooltip as HTMLElement;
                        tooltipEl.classList.remove('opacity-100');
                        tooltipEl.classList.add('opacity-0');
                        setTimeout(() => {
                            tooltipEl.classList.add('hidden');
                        }, 200);
                    });
                }
            });
            (this as any).tooltipClickHandlerAdded = true;
        }
    }

    private escapeHtml(text: string): string {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * After qty / price / cart mismatch on place order: cart checkout → cart page;
     * Buy Now (cart loaded from ?cartId=) → product PDP when slug is known, else all products (e.g. product removed from catalog).
     */
    private navigateAfterCheckoutCartAttention(): void {
        if (this.cartLoadedFromQuery) {
            const item = this.cart?.items?.[0] as { normalizedProduct?: { slug?: string } } | undefined;
            const slug = item?.normalizedProduct?.slug;
            if (slug && String(slug).trim()) {
                window.location.href = '/products/' + encodeURIComponent(String(slug).trim());
                return;
            }
            window.location.href = '/products';
            return;
        }
        window.location.href = '/cart';
    }

    private showQtyMismatchModal(message?: string): void {
        const modal = this.checkoutPage?.querySelector('[data-qty-mismatch-modal]') as HTMLElement | null;
        if (!modal) return;
        const msgEl = modal.querySelector('[data-qty-mismatch-message]') as HTMLElement | null;
        if (msgEl) {
            msgEl.textContent =
                (message && String(message).trim()) ||
                'Some items are no longer available in the selected quantity. Please review and update your cart to place your order.';
        }
        const goBtn = modal.querySelector('[data-qty-mismatch-go-cart]') as HTMLButtonElement | null;
        if (goBtn) {
            if (this.cartLoadedFromQuery) {
                const item = this.cart?.items?.[0] as { normalizedProduct?: { slug?: string } } | undefined;
                const slug = item?.normalizedProduct?.slug;
                goBtn.textContent = slug && String(slug).trim() ? 'View product' : 'Browse products';
            } else {
                goBtn.textContent = 'Go to shopping cart';
            }
        }
        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }

    private hideQtyMismatchModal(): void {
        const modal = this.checkoutPage?.querySelector('[data-qty-mismatch-modal]') as HTMLElement | null;
        if (!modal) return;
        modal.classList.add('hidden');
        document.body.style.overflow = '';
    }

    /** COD with server-computed prepayment (amountDueNow > 0). */
    private shouldPromptCodPrepayment(): boolean {
        if (!this.isPaymentMethodCod() || !this.cart) return false;
        const dueNow = Number((this.cart as { amountDueNow?: number }).amountDueNow);
        return Number.isFinite(dueNow) && dueNow > 0;
    }

    /** Online methods available for COD prepayment (excludes COD). */
    private getCodPrepaymentPaymentMethods(): any[] {
        return this.sortPaymentMethods(
            this.paymentMethods.filter((method) => String(method?.id ?? '').toLowerCase() !== 'cod')
        );
    }

    private ensureCodPrepaymentModal(): void {
        if (this.codPrepaymentModalRoot) return;

        const root = document.createElement('div');
        root.setAttribute('data-cod-prepayment-modal', '');
        root.className = 'fixed inset-0 z-[100] hidden';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-labelledby', 'cod-prepayment-modal-title');
        root.innerHTML = `
            <div data-cod-prepayment-backdrop class="absolute inset-0 bg-black/50" aria-hidden="true"></div>
            <div class="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
                <div
                    class="relative bg-white rounded-[12px] shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto pointer-events-auto font-inter"
                    style="--foreground:#171717;--muted:#4b5563;--surface:#ffffff;--surface-hover:#f9fafb;--border:#e5e7eb;--border-strong:#d1d5db;color:#171717;"
                >
                    <button
                        type="button"
                        data-cod-prepayment-close
                        class="absolute top-3 right-3 p-2 text-muted hover:text-foreground rounded-full"
                        aria-label="Close"
                    >
                        <i class="fas fa-times text-lg" aria-hidden="true"></i>
                    </button>
                    <div class="p-6 pt-8">
                        <h2 id="cod-prepayment-modal-title" class="text-lg font-semibold text-foreground pr-8">
                            Pay prepayment to confirm order
                        </h2>
                        <p class="mt-2 text-sm text-muted" data-cod-prepayment-intro>
                            Choose how you would like to pay the required prepayment now.
                        </p>
                        <p class="mt-3 text-sm text-foreground" data-cod-prepayment-delivery-note></p>
                        <div class="mt-5 space-y-3" data-cod-prepayment-methods-list></div>
                        <button
                            type="button"
                            data-cod-prepayment-pay
                            class="mt-6 w-full py-3 px-4 rounded-[8px] bg-primary text-white font-medium text-[15px] hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
                        ></button>
                        <button
                            type="button"
                            data-cod-prepayment-cancel
                            class="mt-3 w-full py-2.5 px-4 rounded-[8px] border border-border text-foreground text-sm font-medium hover:bg-gray-50 transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </div>
        `;

        root.querySelector('[data-cod-prepayment-backdrop]')?.addEventListener('click', () => {
            this.closeCodPrepaymentModal();
        });
        root.querySelector('[data-cod-prepayment-close]')?.addEventListener('click', () => {
            this.closeCodPrepaymentModal();
        });
        root.querySelector('[data-cod-prepayment-cancel]')?.addEventListener('click', () => {
            this.closeCodPrepaymentModal();
        });
        root.querySelector('[data-cod-prepayment-pay]')?.addEventListener('click', (e) => {
            e.preventDefault();
            void this.handleCodPrepaymentPay();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || !this.showCodPrepaymentModal) return;
            this.closeCodPrepaymentModal();
        });

        document.body.appendChild(root);
        this.codPrepaymentModalRoot = root;
    }

    private openCodPrepaymentModal(): void {
        const methods = this.getCodPrepaymentPaymentMethods();
        if (!methods.length) {
            void this.handlePlaceOrder();
            return;
        }

        this.syncSelectedPrepaymentMethodFromCart();
        this.ensureCodPrepaymentModal();

        const currentValid = methods.some(
            (m) => String(m?.id ?? '') === this.codPrepaymentMethodId
        );
        if (!currentValid) {
            const defaultId = String(methods[0]?.id ?? '');
            if (defaultId) {
                void this.selectCodPrepaymentMethod(defaultId);
            }
        }

        this.showCodPrepaymentModal = true;
        this.renderCodPrepaymentModalMethods();
        this.updateCodPrepaymentModalAmounts();
        this.updateCodPrepaymentModalVisibility();
        document.body.style.overflow = 'hidden';
    }

    private setCodPrepaymentModalBusy(busy: boolean): void {
        const root = this.codPrepaymentModalRoot;
        const list = root?.querySelector('[data-cod-prepayment-methods-list]') as HTMLElement | null;
        if (list) {
            list.classList.toggle('opacity-60', busy);
            list.classList.toggle('pointer-events-none', busy);
            list.setAttribute('aria-busy', busy ? 'true' : 'false');
        }

        const payBtn = root?.querySelector('[data-cod-prepayment-pay]') as HTMLButtonElement | null;
        if (payBtn) {
            payBtn.disabled = busy;
        }

        this.checkoutPage?.querySelectorAll('[data-place-order]').forEach((btn) => {
            const el = btn as HTMLButtonElement;
            if (busy) {
                el.disabled = true;
            } else if (el.getAttribute('data-loading') !== 'true') {
                el.disabled = false;
            }
        });
    }

    private async selectCodPrepaymentMethod(methodId: string): Promise<void> {
        if (!methodId) return;

        const listEl = this.codPrepaymentModalRoot?.querySelector(
            '[data-cod-prepayment-methods-list]'
        ) as HTMLElement | null;
        if (listEl?.getAttribute('aria-busy') === 'true') return;

        const cartSelected = (this.cart as { selectedPrepaymentMethodId?: string })
            ?.selectedPrepaymentMethodId;
        if (this.codPrepaymentMethodId === methodId && cartSelected === methodId) {
            this.updateCodPrepaymentModalMethodSelection();
            return;
        }

        this.codPrepaymentMethodId = methodId;
        this.updateCodPrepaymentModalMethodSelection();

        const { ok } = await this.saveCheckoutContext('update-prepayment-method', methodId);
        if (!ok) {
            this.syncSelectedPrepaymentMethodFromCart();
            this.updateCodPrepaymentModalMethodSelection();
            return;
        }

        this.updateCodPrepaymentModalAmounts();
    }

    private closeCodPrepaymentModal(): void {
        this.showCodPrepaymentModal = false;
        this.updateCodPrepaymentModalVisibility();
        if (!this.showUpiDrawer) {
            document.body.style.overflow = '';
        }
    }

    private handleCodPrepaymentPay(): void {
        const listEl = this.codPrepaymentModalRoot?.querySelector(
            '[data-cod-prepayment-methods-list]'
        ) as HTMLElement | null;
        if (listEl?.getAttribute('aria-busy') === 'true') return;

        const payBtn = this.codPrepaymentModalRoot?.querySelector(
            '[data-cod-prepayment-pay]'
        ) as HTMLButtonElement | null;
        if (payBtn?.disabled) return;

        const prepaymentId = this.getSelectedPrepaymentMethodId().toLowerCase();
        if (prepaymentId === 'upi') {
            this.closeCodPrepaymentModal();
            this.upiDrawerForCodPrepayment = true;
            this.showUpiDrawer = true;
            this.updateUpiDrawer();
            document.body.style.overflow = 'hidden';
            return;
        }

        this.closeCodPrepaymentModal();
        void this.handlePlaceOrder(undefined, { fromCodPrepaymentModal: true });
    }

    private closeUpiDrawer(): void {
        this.showUpiDrawer = false;
        this.upiDrawerForCodPrepayment = false;
        this.collapseUpiQrPanel();
        this.updateUpiDrawer();
        if (!this.showCodPrepaymentModal) {
            document.body.style.overflow = '';
        }
    }

    private collapseUpiQrPanel(): void {
        const panel = this.checkoutPage?.querySelector('[data-upi-qr-panel]') as HTMLElement | null;
        const toggle = this.checkoutPage?.querySelector('[data-toggle-upi-qr]') as HTMLElement | null;
        const label = this.checkoutPage?.querySelector('[data-upi-qr-toggle-label]') as HTMLElement | null;
        const chevron = this.checkoutPage?.querySelector('[data-upi-qr-toggle-chevron]') as HTMLElement | null;
        panel?.classList.add('hidden');
        toggle?.setAttribute('aria-expanded', 'false');
        toggle?.classList.remove('border-primary', 'bg-primary/5');
        if (label) label.textContent = 'Scan QR code & pay';
        chevron?.classList.remove('rotate-180');
    }

    private toggleUpiQrPanel(): void {
        const panel = this.checkoutPage?.querySelector('[data-upi-qr-panel]') as HTMLElement | null;
        const toggle = this.checkoutPage?.querySelector('[data-toggle-upi-qr]') as HTMLElement | null;
        const label = this.checkoutPage?.querySelector('[data-upi-qr-toggle-label]') as HTMLElement | null;
        const chevron = this.checkoutPage?.querySelector('[data-upi-qr-toggle-chevron]') as HTMLElement | null;
        if (!panel || !toggle) return;

        const isHidden = panel.classList.contains('hidden');
        if (isHidden) {
            panel.classList.remove('hidden');
            toggle.setAttribute('aria-expanded', 'true');
            toggle.classList.add('border-primary', 'bg-primary/5');
            if (label) label.textContent = 'Hide QR code';
            chevron?.classList.add('rotate-180');

            const upiQrCodeEl = this.checkoutPage?.querySelector('[data-upi-qr-code]') as HTMLImageElement | null;
            const upiId = this.getResolvedUpiId();
            if (upiQrCodeEl && upiId && this.cart) {
                const upiPaymentUrl = `upi://pay?pa=${encodeURIComponent(upiId)}`;
                upiQrCodeEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=256x256&data=${encodeURIComponent(upiPaymentUrl)}`;
            }
        } else {
            this.collapseUpiQrPanel();
        }
    }

    private getUpiDrawerAmount(): number {
        if (!this.cart) return 0;
        if (this.upiDrawerForCodPrepayment) {
            const amounts = this.getCartCodPrePaymentAmounts();
            if (amounts && amounts.dueNow > 0) {
                return amounts.dueNow;
            }
            const dueNow = Number((this.cart as { amountDueNow?: number }).amountDueNow);
            if (Number.isFinite(dueNow) && dueNow > 0) {
                return dueNow;
            }
        }
        return Number(this.cart.totalWithTax) || 0;
    }

    private updateCodPrepaymentModalVisibility(): void {
        const root = this.codPrepaymentModalRoot;
        if (!root) return;
        root.classList.toggle('hidden', !this.showCodPrepaymentModal);
    }

    private updateCodPrepaymentModalAmounts(): void {
        const root = this.codPrepaymentModalRoot;
        if (!root) return;

        const amounts = this.getCartCodPrePaymentAmounts();
        const dueNow = amounts?.dueNow ?? 0;
        const onDelivery = amounts?.onDelivery ?? 0;

        const deliveryNote = root.querySelector('[data-cod-prepayment-delivery-note]') as HTMLElement | null;
        if (deliveryNote) {
            if (onDelivery > 0) {
                deliveryNote.textContent = `Pay ${getCurrencySymbol()}${onDelivery.toFixed(2)} remaining on delivery after prepayment.`;
            } else {
                deliveryNote.textContent = 'Pay the remaining balance on delivery after prepayment.';
            }
        }

        const payBtn = root.querySelector('[data-cod-prepayment-pay]') as HTMLButtonElement | null;
        if (payBtn) {
            payBtn.textContent = `Pay ${getCurrencySymbol()}${dueNow.toFixed(2)} now`;
        }
    }

    private renderCodPrepaymentModalMethods(): void {
        const root = this.codPrepaymentModalRoot;
        const listEl = root?.querySelector('[data-cod-prepayment-methods-list]') as HTMLElement | null;
        if (!listEl) return;

        const methods = this.getCodPrepaymentPaymentMethods();
        listEl.innerHTML = '';

        methods.forEach((method, index) => {
            const methodId = String(method.id ?? '');
            const label = document.createElement('label');
            label.className =
                'flex items-start p-4 border-2 rounded-[8px] cursor-pointer transition-all border-border hover:border-border-strong';
            label.setAttribute('data-cod-prepayment-method-id', methodId);

            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'codPrepaymentPayment';
            radio.value = methodId;
            radio.className = 'mt-1 text-primary focus:ring-primary w-5 h-5';
            radio.checked = this.codPrepaymentMethodId === methodId;

            const contentWrap = document.createElement('div');
            contentWrap.className = 'ml-4 flex-1';
            contentWrap.innerHTML = this.buildPaymentMethodInnerHtml(method, {
                recommended: index === 0,
            });

            label.appendChild(radio);
            label.appendChild(contentWrap);
            listEl.appendChild(label);

            const selectMethod = () => {
                void this.selectCodPrepaymentMethod(methodId);
            };
            label.addEventListener('click', selectMethod);
            radio.addEventListener('change', () => {
                if (radio.checked) void this.selectCodPrepaymentMethod(methodId);
            });
        });

        this.updateCodPrepaymentModalMethodSelection();
    }

    private updateCodPrepaymentModalMethodSelection(): void {
        const root = this.codPrepaymentModalRoot;
        if (!root) return;

        root.querySelectorAll('[data-cod-prepayment-method-id]').forEach((button) => {
            const methodId = button.getAttribute('data-cod-prepayment-method-id');
            if (!methodId) return;

            const isSelected = this.codPrepaymentMethodId === methodId;
            const radioInput = button.querySelector('input[type="radio"]') as HTMLInputElement | null;

            if (isSelected) {
                button.classList.remove('border-border', 'hover:border-border-strong');
                button.classList.add('border-primary', 'bg-primary/10');
            } else {
                button.classList.remove('border-primary', 'bg-primary/10');
                button.classList.add('border-border', 'hover:border-border-strong');
            }

            if (radioInput) radioInput.checked = isSelected;
        });
    }

    private async handlePlaceOrder(
        upiTransactionId?: string,
        options?: { fromCodPrepaymentModal?: boolean; clickedPlaceOrderButton?: HTMLElement }
    ): Promise<void> {
        if (!this.cart) return;

        const codPrepaymentViaUpi = this.upiDrawerForCodPrepayment;
        this.upiDrawerForCodPrepayment = false;

        const placeOrderButton = this.checkoutPage?.querySelector('[data-place-order]') as HTMLElement;
        const upiConfirmButton = this.checkoutPage?.querySelector('[data-confirm-upi-payment]') as HTMLElement;
        const codPrepaymentPayButton = this.codPrepaymentModalRoot?.querySelector(
            '[data-cod-prepayment-pay]'
        ) as HTMLButtonElement | null;

        let activeButton: HTMLElement | null;
        if (options?.fromCodPrepaymentModal) {
            activeButton = codPrepaymentPayButton;
        } else if (upiTransactionId !== undefined || codPrepaymentViaUpi) {
            activeButton = upiConfirmButton;
        } else {
            activeButton = options?.clickedPlaceOrderButton ?? placeOrderButton;
        }

        const buttonText = activeButton?.querySelector('[data-button-text]') as HTMLElement | null;
        const loadingText = activeButton?.querySelector('[data-loading-text]') as HTMLElement | null;
        const codPrepayOriginalLabel =
            options?.fromCodPrepaymentModal && codPrepaymentPayButton
                ? codPrepaymentPayButton.textContent
                : null;

        if (activeButton) {
            activeButton.setAttribute('data-loading', 'true');
            activeButton.setAttribute('disabled', 'true');
        }
        if (buttonText) buttonText.classList.add('hidden');
        if (loadingText) loadingText.classList.remove('hidden');
        this.checkoutPage?.querySelectorAll('[data-place-order]').forEach((btn) => {
            if (btn !== activeButton) {
                (btn as HTMLButtonElement).disabled = true;
            }
        });
        if (options?.fromCodPrepaymentModal && codPrepaymentPayButton && !buttonText) {
            codPrepaymentPayButton.textContent = 'Processing...';
        }

        // Close UPI drawer immediately when placing order (to prevent flashing)
        if (this.showUpiDrawer) {
            this.showUpiDrawer = false;
            this.updateUpiDrawer();
            // Restore body scroll
            document.body.style.overflow = '';
        }

        // Hide checkout content to prevent flashing of payment step
        const checkoutContent = this.checkoutPage?.querySelector('[data-checkout-content]') as HTMLElement;
        if (checkoutContent) {
            checkoutContent.style.opacity = '0.5';
            checkoutContent.style.pointerEvents = 'none';
        }

        try {
            const isDirectUpi =
                this.paymentMethod === 'upi' || codPrepaymentViaUpi;
            const directPaymentTransactionId = isDirectUpi
                ? upiTransactionId?.trim() || undefined
                : undefined;

            const customerNoteInput = this.checkoutPage?.querySelector('[data-customer-note]') as HTMLTextAreaElement | null;
            const customerNote = customerNoteInput?.value?.trim() || '';

            const orderData = {
                sessionId: '',
                trackerId: '',
                origin: window.location.origin,
                cartId: this.cart._id,
                totalWithTaxAsDisplayedInUI: Number(this.cart.totalWithTax) || 0,
                customerNote,
                ...(directPaymentTransactionId !== undefined
                    ? { directPaymentTransactionId }
                    : {}),
            };

            try {
                const sessionId = globalThis.getAnalyticsManager()?.core?.getSessionId();
                if (sessionId) {
                    orderData.sessionId = sessionId;
                }
    
                const trackerId = globalThis.getTrackerId();
                if (trackerId) {
                    orderData.trackerId = trackerId;
                }
            } catch (e) {
    
            }

            const response = await fetch(CHECKOUT_API.orders, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(orderData)
            });

            if (!response.ok) {
                let errorData: any = null;
                try {
                    errorData = await response.json();
                } catch {
                    // ignore JSON parse errors and fall back to generic error
                }

                if (
                    errorData?.error === 'qty_mismatch_checkout' ||
                    errorData?.error === 'price_mismatch_checkout' ||
                    errorData?.error === 'cart_mismatch_checkout' ||
                    errorData?.error === 'coupon_invalid_checkout'
                ) {
                    this.showQtyMismatchModal(errorData?.message);

                    // Restore button state and checkout content
                    this.restorePlaceOrderButtonState(
                        activeButton,
                        buttonText,
                        loadingText,
                        options?.fromCodPrepaymentModal ? codPrepayOriginalLabel : null
                    );
                    if (checkoutContent) {
                        checkoutContent.style.opacity = '1';
                        checkoutContent.style.pointerEvents = 'auto';
                    }
                    return;
                }

                if (errorData?.error === 'store_temporarily_closed') {
                    window.location.reload();
                    return;
                }

                if (errorData?.error === 'secondary_phone_required') {
                    alert('A secondary phone number is now required. The page will reload so you can add it.');
                    window.location.reload();
                    return;
                }

                throw new Error(errorData?.error || 'Failed to create order');
            }

            const result = await response.json();

            // Close UPI drawer if open
            if (this.showUpiDrawer) {
                this.showUpiDrawer = false;
                this.upiTransactionId = '';
                this.updateUpiDrawer();
                // Restore body scroll
                document.body.style.overflow = '';
            }

            // Show loading overlay before redirect
            if (checkoutContent) {
                checkoutContent.style.opacity = '0.5';
            }

            // Navigate to next URL
            window.location.replace(result.nextUrl);

        } catch (error) {
            console.error('Error creating order:', error);
            alert('Failed to create order. Please try again.');

            this.restorePlaceOrderButtonState(
                activeButton,
                buttonText,
                loadingText,
                options?.fromCodPrepaymentModal ? codPrepayOriginalLabel : null
            );

            if (checkoutContent) {
                checkoutContent.style.opacity = '1';
                checkoutContent.style.pointerEvents = 'auto';
            }
        }
    }

    private restorePlaceOrderButtonState(
        activeButton: HTMLElement | null,
        buttonText: HTMLElement | null,
        loadingText: HTMLElement | null,
        codPrepayOriginalLabel: string | null
    ): void {
        if (activeButton) {
            activeButton.removeAttribute('data-loading');
            activeButton.removeAttribute('disabled');
        }
        if (buttonText) buttonText.classList.remove('hidden');
        if (loadingText) loadingText.classList.add('hidden');
        if (codPrepayOriginalLabel != null && activeButton) {
            activeButton.textContent = codPrepayOriginalLabel;
        }
        this.checkoutPage?.querySelectorAll('[data-place-order]').forEach((btn) => {
            if (btn !== activeButton) {
                (btn as HTMLButtonElement).disabled = false;
            }
        });
    }

    /** When true, confirm button is disabled until transaction ID is entered. Source: server-rendered data attribute (missing = optional). */
    private isUpiTransactionIdRequired(): boolean {
        return this.checkoutPage?.querySelector('[data-upi-drawer]')?.getAttribute('data-upi-require-transaction-id') === 'true';
    }

    private updateUpiConfirmButtonState(): void {
        const requireTransactionId = this.isUpiTransactionIdRequired();
        const transactionIdInput = this.checkoutPage?.querySelector('[data-upi-transaction-id]') as HTMLInputElement;
        const confirmButton = this.checkoutPage?.querySelector('[data-confirm-upi-payment]') as HTMLButtonElement;
        if (!confirmButton) return;
        confirmButton.disabled = requireTransactionId && !transactionIdInput?.value?.trim();
    }

    private handleConfirmUpiPayment(): void {
        const transactionIdInput = this.checkoutPage?.querySelector('[data-upi-transaction-id]') as HTMLInputElement;
        const transactionId = transactionIdInput?.value.trim() || '';
        this.handlePlaceOrder(transactionId || undefined);
    }

    private async handleCopyUpiId(): Promise<void> {
        // Get UPI ID text from the displayed element
        const upiIdEl = this.checkoutPage?.querySelector('[data-upi-id]') as HTMLElement;
        if (!upiIdEl) {
            alert('UPI ID not available');
            return;
        }

        const upiId = upiIdEl.textContent?.trim() || '';
        if (!upiId) {
            alert('UPI ID not available');
            return;
        }

        try {
            // Try modern clipboard API first
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(upiId);
                // Show feedback
                const copyButton = this.checkoutPage?.querySelector('[data-copy-upi-id]') as HTMLElement;
                if (copyButton) {
                    const originalHTML = copyButton.innerHTML;
                    copyButton.innerHTML = '<i class="fas fa-check text-green-600"></i>';
                    setTimeout(() => {
                        copyButton.innerHTML = originalHTML;
                    }, 2000);
                }
            } else {
                // Fallback for older browsers
                const textArea = document.createElement('textarea');
                textArea.value = upiId;
                textArea.style.position = 'fixed';
                textArea.style.left = '-999999px';
                textArea.style.top = '-999999px';
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();
                const successful = document.execCommand('copy');
                document.body.removeChild(textArea);
                
                if (successful) {
                    alert('UPI ID copied to clipboard!');
                } else {
                    alert(`UPI ID: ${upiId}\n\nPlease copy manually`);
                }
            }
        } catch (error) {
            console.error('Failed to copy UPI ID:', error);
            alert(`UPI ID: ${upiId}\n\nPlease copy manually`);
        }
    }

    private getResolvedUpiId(): string | null {
        const upiMethod = this.paymentMethods.find(m => m.id === 'upi');
        if (upiMethod?.upiId) {
            return String(upiMethod.upiId).trim() || null;
        }

        const upiIdEl = this.checkoutPage?.querySelector('[data-upi-id]') as HTMLElement;
        if (upiIdEl) {
            const currentText = upiIdEl.textContent?.trim() || '';
            if (currentText) {
                return currentText;
            }
        }

        return null;
    }

    private getCustomerFirstName(): string {
        const fullName = this.getCheckoutCustomerAddress().name;
        if (!fullName) return 'customer';
        const firstName = fullName.split(/\s+/)[0]?.trim();
        return firstName || 'customer';
    }

    private updateUpiDrawer(): void {
        const upiDrawer = this.checkoutPage?.querySelector('[data-upi-drawer]') as HTMLElement;
        const upiDrawerContent = this.checkoutPage?.querySelector('[data-upi-drawer-content]') as HTMLElement;
        if (upiDrawer) {
            if (this.showUpiDrawer) {
                upiDrawer.classList.remove('hidden');
                // Use setTimeout to ensure the DOM has updated before animating
                setTimeout(() => {
                    if (upiDrawerContent) {
                        upiDrawerContent.style.transform = 'translateX(0)';
                    }
                }, 10); 
                
                const upiIdEl = this.checkoutPage?.querySelector('[data-upi-id]') as HTMLElement;
                const upiAmountEl = this.checkoutPage?.querySelector('[data-upi-amount]') as HTMLElement;
                const upiCustomerFirstNameEl = this.checkoutPage?.querySelector('[data-upi-customer-first-name]') as HTMLElement;
                const upiId = this.getResolvedUpiId();
                
                // Update UPI ID in the element if we found it
                if (upiId && upiIdEl) {
                    upiIdEl.textContent = upiId;
                }
                
                // Full cart total for direct UPI; amountDueNow for COD prepayment
                if (upiAmountEl && this.cart) {
                    upiAmountEl.textContent = `${getCurrencySymbol()}${this.getUpiDrawerAmount().toFixed(2)}`;
                }

                if (upiCustomerFirstNameEl) {
                    upiCustomerFirstNameEl.textContent = this.getCustomerFirstName();
                }
                
                // Generate QR code when panel is opened via toggleUpiQrPanel()
                this.updateUpiConfirmButtonState();
            } else {
                this.collapseUpiQrPanel();
                // Animate out before hiding
                if (upiDrawerContent) {
                    upiDrawerContent.style.transform = 'translateX(100%)';
                    setTimeout(() => {
                        upiDrawer.classList.add('hidden');
                    }, 300);
                } else {
                    upiDrawer.classList.add('hidden');
                }
            }
        }
    }

    private showLoading(): void {
        const loadingEl = this.checkoutPage?.querySelector('[data-checkout-loading]') as HTMLElement;
        const errorEl = this.checkoutPage?.querySelector('[data-checkout-error]') as HTMLElement;
        const emptyEl = this.checkoutPage?.querySelector('[data-empty-cart]') as HTMLElement;
        const contentEl = this.checkoutPage?.querySelector('[data-checkout-content]') as HTMLElement;

        if (loadingEl) loadingEl.classList.remove('hidden');
        if (errorEl) errorEl.classList.add('hidden');
        if (emptyEl) emptyEl.classList.add('hidden');
        if (contentEl) contentEl.classList.add('hidden');
    }

    private showError(message: string): void {
        const loadingEl = this.checkoutPage?.querySelector('[data-checkout-loading]') as HTMLElement;
        const errorEl = this.checkoutPage?.querySelector('[data-checkout-error]') as HTMLElement;
        const errorMessageEl = this.checkoutPage?.querySelector('[data-error-message]') as HTMLElement;
        const emptyEl = this.checkoutPage?.querySelector('[data-empty-cart]') as HTMLElement;
        const contentEl = this.checkoutPage?.querySelector('[data-checkout-content]') as HTMLElement;

        if (loadingEl) loadingEl.classList.add('hidden');
        if (errorEl) errorEl.classList.remove('hidden');
        if (errorMessageEl) errorMessageEl.textContent = message;
        if (emptyEl) emptyEl.classList.add('hidden');
        if (contentEl) contentEl.classList.add('hidden');
    }

    private showEmptyCart(): void {
        const loadingEl = this.checkoutPage?.querySelector('[data-checkout-loading]') as HTMLElement;
        const errorEl = this.checkoutPage?.querySelector('[data-checkout-error]') as HTMLElement;
        const emptyEl = this.checkoutPage?.querySelector('[data-empty-cart]') as HTMLElement;
        const contentEl = this.checkoutPage?.querySelector('[data-checkout-content]') as HTMLElement;

        if (loadingEl) loadingEl.classList.add('hidden');
        if (errorEl) errorEl.classList.add('hidden');
        if (emptyEl) emptyEl.classList.remove('hidden');
        if (contentEl) contentEl.classList.add('hidden');
    }

    private showCheckoutContent(): void {
        const loadingEl = this.checkoutPage?.querySelector('[data-checkout-loading]') as HTMLElement;
        const errorEl = this.checkoutPage?.querySelector('[data-checkout-error]') as HTMLElement;
        const emptyEl = this.checkoutPage?.querySelector('[data-empty-cart]') as HTMLElement;
        const contentEl = this.checkoutPage?.querySelector('[data-checkout-content]') as HTMLElement;

        if (loadingEl) loadingEl.classList.add('hidden');
        if (errorEl) errorEl.classList.add('hidden');
        if (emptyEl) emptyEl.classList.add('hidden');
        if (contentEl) contentEl.classList.remove('hidden');
    }

    // Saved Addresses Management
    private getSavedAddresses(): any[] {
        try {
            const saved = localStorage.getItem('xpress_saved_addresses');
            return saved ? JSON.parse(saved) : [];
        } catch (error) {
            console.error('Error loading saved addresses:', error);
            return [];
        }
    }

    private saveAddressesToStorage(addresses: any[]): void {
        try {
            localStorage.setItem('xpress_saved_addresses', JSON.stringify(addresses));
        } catch (error) {
            console.error('Error saving addresses:', error);
        }
    }

    private loadSavedAddresses(): void {
        const savedAddressesSection = this.checkoutPage?.querySelector('[data-saved-addresses-section]') as HTMLElement;
        const addressFormSection = this.checkoutPage?.querySelector('[data-address-form-section]') as HTMLElement;

        const addresses = this.getSavedAddresses();
        const hasVisibleAddresses = addresses.some((a) => this.shouldShowSavedAddress(a));

        if (hasVisibleAddresses) {
            this.renderSavedAddresses(addresses);
            if (savedAddressesSection) savedAddressesSection.classList.remove('hidden');
            // Only show form when user selects a saved address or clicks "Add new address"
            if (addressFormSection) addressFormSection.classList.add('hidden');

            const visible = addresses
                .map((address, index) => ({ address, index }))
                .filter(({ address }) => this.shouldShowSavedAddress(address));
            if (visible.length === 1 && this.savedAddressMissingRequiredFields(visible[0].address)) {
                this.editAddress(visible[0].address, visible[0].index);
            }
            return;
        }

        // No saved addresses => show form
        if (savedAddressesSection) savedAddressesSection.classList.add('hidden');
        if (addressFormSection) addressFormSection.classList.remove('hidden');

        // Keep save checkbox checked by default (for new addresses)
        const saveAddressCheckbox = this.checkoutPage?.querySelector('[data-save-address-checkbox]') as HTMLInputElement;
        if (saveAddressCheckbox) saveAddressCheckbox.checked = true;
        
        // Update deliver button state
        this.updateDeliverButtonState();
    }

    private isFormFilled(): boolean {
        return !!(
            this.deliveryForm.name?.trim() &&
            this.deliveryForm.phone?.trim() &&
            this.deliveryForm.address?.trim() &&
            this.deliveryForm.city?.trim() &&
            this.deliveryForm.country?.trim() &&
            this.getStateValue().trim() &&
            this.deliveryForm.pinCode?.trim() &&
            (!this.isEmailRequired() || this.deliveryForm.email?.trim()) &&
            (!this.isSecondaryPhoneRequired() || this.deliveryForm.secondaryPhone.trim())
        );
    }

    private isAddressValid(): boolean {
        if (this.selectedAddressIndex !== null) {
            const selected = this.getSavedAddresses()[this.selectedAddressIndex];
            if (!this.savedAddressMissingRequiredFields(selected)) {
                return true;
            }
        }
        return this.isFormFilled();
    }

    private updateDeliverButtonState(): void {
        const isValid = this.isAddressValid();
        const deliverButtons = this.checkoutPage?.querySelectorAll('[data-step-1-button] [data-next-step], [data-step-content="1"] [data-next-step]') as NodeListOf<HTMLButtonElement>;
        
        if (deliverButtons) {
            deliverButtons.forEach(button => {
                if (isValid) {
                    button.removeAttribute('disabled');
                    button.classList.remove('disabled:bg-[#E5E7EB]', 'disabled:text-[#6B7280]', 'disabled:cursor-not-allowed', 'disabled:hover:bg-[#E5E7EB]', 'disabled:opacity-60');
                } else {
                    button.setAttribute('disabled', 'true');
                    button.classList.add('disabled:bg-[#E5E7EB]', 'disabled:text-[#6B7280]', 'disabled:cursor-not-allowed', 'disabled:hover:bg-[#E5E7EB]', 'disabled:opacity-60');
                }
            });
        }
    }

    private updateAddressRadioButtons(): void {
        const addressesList = this.checkoutPage?.querySelector('[data-saved-addresses-list]') as HTMLElement;
        if (!addressesList) return;

        const addressCards = addressesList.querySelectorAll('[data-address-index]');

        addressCards.forEach((card) => {
            const radioButton = card.querySelector('[data-address-radio]') as HTMLInputElement;
            if (!radioButton) return;

            const addressIndex = parseInt(card.getAttribute('data-address-index') || '-1');
            const isSelected = this.selectedAddressIndex === addressIndex;

            // Radio button is only enabled if the address is selected
            radioButton.disabled = !isSelected;
            radioButton.checked = isSelected;

            // Update border and background color based on selection (matching payment method cards)
            if (isSelected) {
                card.classList.remove('border-border', 'hover:border-border-strong');
                card.classList.add('border-primary', 'bg-primary/10');
            } else {
                card.classList.remove('border-primary', 'bg-primary/10');
                card.classList.add('border-border', 'hover:border-border-strong');
            }
        });
    }

    private renderSavedAddresses(addresses: any[]): void {
        const addressesList = this.checkoutPage?.querySelector('[data-saved-addresses-list]') as HTMLElement;
        if (!addressesList) return;

        // Remove existing document click listener if any
        if ((this as any).addressDropdownClickListener) {
            document.removeEventListener('click', (this as any).addressDropdownClickListener);
        }

        // Add single document click listener to close all dropdowns
        (this as any).addressDropdownClickListener = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            const allDropdowns = addressesList.querySelectorAll('[data-menu-dropdown]');
            
            // Check if click is inside any dropdown menu or toggle button
            const clickedInsideMenu = target.closest('[data-menu-dropdown]') || target.closest('[data-menu-toggle]');
            
            // If clicked outside all menus, close all dropdowns
            if (!clickedInsideMenu) {
                allDropdowns.forEach((dropdown) => {
                    dropdown.classList.add('hidden');
                });
            }
        };
        document.addEventListener('click', (this as any).addressDropdownClickListener);

        addressesList.innerHTML = '';

        addresses.forEach((address, index) => {
            if (!this.shouldShowSavedAddress(address)) return;

            const addressCard = document.createElement('div');
            const isSelected = this.selectedAddressIndex === index;
            const countryName = savedCountryName(address.country);
            
            addressCard.className = `flex items-start p-4 border-2 rounded-xl cursor-pointer transition-all border-border hover:border-border-strong ${isSelected ? 'border-primary bg-primary/10' : ''}`;
            addressCard.setAttribute('data-address-index', index.toString());
            
            addressCard.innerHTML = `
                <input 
                    type="radio" 
                    name="saved-address" 
                    data-address-radio
                    class="mt-1 text-primary focus:ring-primary w-5 h-5 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    ${isSelected ? 'checked' : ''}
                    ${isSelected ? '' : 'disabled'}
                />
                <div class="ml-4 flex-1" data-address-content>
                    <p class="font-inter font-medium text-foreground text-base mb-1">${address.name}</p>
                    <p class="text-sm text-muted font-inter font-normal">${address.address}</p>
                    <p class="text-sm text-muted font-inter font-normal">${address.city}, ${effectiveState(countryName, address.state ?? '', address.stateInput ?? '')}</p>
                    <p class="text-sm text-muted font-inter font-normal">${countryName} - ${address.pinCode}</p>
                    <p class="text-sm text-muted font-inter font-normal mt-1">Phone: ${address.phone}</p>
                    ${this.isSecondaryPhoneEnabled() && address.secondaryPhone ? `<p class="text-sm text-muted font-inter font-normal">Alt. Phone: ${this.escapeHtml(address.secondaryPhone)}</p>` : ''}
                    ${address.email ? `<p class="text-sm text-muted font-inter font-normal">Email: ${address.email}</p>` : ''}
                </div>
                <div class="relative ml-4">
                    <button 
                        data-menu-toggle="${index}" 
                        class="p-2 text-muted hover:text-foreground transition-colors rounded-lg hover:bg-surface-hover" 
                        title="More options"
                    >
                        <i class="fas fa-ellipsis-v"></i>
                    </button>
                    <div 
                        data-menu-dropdown="${index}" 
                        class="hidden absolute right-0 top-full mt-1 bg-surface border border-border rounded-lg shadow-lg z-50 min-w-[120px] overflow-hidden"
                    >
                        <button 
                            data-edit-address="${index}" 
                            class="w-full px-4 py-2 text-left text-sm text-foreground hover:bg-surface-hover transition-colors flex items-center gap-2 font-inter font-normal"
                        >
                            <i class="fas fa-edit text-xs"></i>
                            <span>Edit</span>
                        </button>
                        <button 
                            data-delete-address="${index}" 
                            class="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2 font-inter font-normal"
                        >
                            <i class="fas fa-trash text-xs"></i>
                            <span>Delete</span>
                        </button>
                    </div>
                </div>
            `;

            // Select address on click (except on buttons and dropdown)
            addressCard.addEventListener('click', (e) => {
                const target = e.target as HTMLElement;
                if (!target.closest('button') && !target.closest('input[type="radio"]') && !target.closest('[data-menu-dropdown]')) {
                    this.selectAddress(address, index);
                }
            });

            // Radio button click handler
            const radioButton = addressCard.querySelector('[data-address-radio]') as HTMLInputElement;
            radioButton?.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!radioButton.disabled) {
                    this.selectAddress(address, index);
                }
            });

            // Three dots menu toggle
            const menuToggle = addressCard.querySelector(`[data-menu-toggle="${index}"]`) as HTMLElement;
            const menuDropdown = addressCard.querySelector(`[data-menu-dropdown="${index}"]`) as HTMLElement;
            
            menuToggle?.addEventListener('click', (e) => {
                e.stopPropagation();
                // Close all other dropdowns
                const allDropdowns = addressesList.querySelectorAll('[data-menu-dropdown]');
                allDropdowns.forEach((dropdown) => {
                    if (dropdown !== menuDropdown) {
                        dropdown.classList.add('hidden');
                    }
                });
                // Toggle current dropdown
                menuDropdown?.classList.toggle('hidden');
            });

            // Edit button
            const editButton = addressCard.querySelector(`[data-edit-address="${index}"]`) as HTMLElement;
            editButton?.addEventListener('click', (e) => {
                e.stopPropagation();
                menuDropdown?.classList.add('hidden');
                this.editAddress(address, index);
            });

            // Delete button
            const deleteButton = addressCard.querySelector(`[data-delete-address="${index}"]`) as HTMLElement;
            deleteButton?.addEventListener('click', (e) => {
                e.stopPropagation();
                menuDropdown?.classList.add('hidden');
                this.promptDeleteAddress(index);
            });

            addressesList.appendChild(addressCard);
        });
    }

    private selectAddress(address: any, index?: number, showForm: boolean = false): void {
        if (!showForm && index !== undefined && this.savedAddressMissingRequiredFields(address)) {
            this.editAddress(address, index);
            return;
        }

        // Set selected address index if provided
        if (index !== undefined) {
            this.selectedAddressIndex = index;
        }

        // Populate form with selected address
        const country = savedCountryName(address.country) || this.getStoreCountryDisplayName();
        this.deliveryForm = {
            name: address.name || '',
            email: address.email || '',
            phone: address.phone?.split(' ').slice(1).join(' ') || '',
            phonePrefix: address.phone?.split(' ')[0] || this.getStoreDialCode(),
            secondaryPhone: address.secondaryPhone?.split(' ').slice(1).join(' ') || '',
            secondaryPhonePrefix: address.secondaryPhone?.split(' ')[0] || this.getStoreDialCode(),
            address: address.address || '',
            city: address.city || '',
            country,
            state: country === 'India' ? (address.state ?? '') : '',
            stateInput: country !== 'India' ? (address.stateInput ?? '') : '',
            pinCode: address.pinCode || ''
        };

        // Sync form field values (listeners already attached in init)
        this.syncDeliveryFormToFields();

        // Update radio buttons
        this.updateAddressRadioButtons();

        // Update deliver button state
        this.updateDeliverButtonState();

        // Uncheck save checkbox when a saved address is selected (to prevent duplicates)
        const saveAddressCheckbox = this.checkoutPage?.querySelector('[data-save-address-checkbox]') as HTMLInputElement;
        if (saveAddressCheckbox && index !== undefined) {
            saveAddressCheckbox.checked = false;
        }
        
        // Only show form if explicitly requested (e.g., when editing)
        if (showForm) {
            const savedAddressesSection = this.checkoutPage?.querySelector('[data-saved-addresses-section]') as HTMLElement;
            const addressFormSection = this.checkoutPage?.querySelector('[data-address-form-section]') as HTMLElement;
            if (savedAddressesSection) savedAddressesSection.classList.add('hidden');
            if (addressFormSection) addressFormSection.classList.remove('hidden');
        }
    }

    private editAddress(address: any, index: number): void {
        // Populate form with address to edit and show form
        this.selectAddress(address, index, true);
        // Store the index for updating instead of creating new
        (this as any).editingAddressIndex = index;
    }

    private promptDeleteAddress(index: number): void {
        this.pendingDeleteAddressIndex = index;
        this.showDeleteAddressModal();
    }

    private showDeleteAddressModal(): void {
        const modal = this.checkoutPage?.querySelector('[data-delete-address-modal]') as HTMLElement | null;
        if (!modal) return;
        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }

    private hideDeleteAddressModal(): void {
        const modal = this.checkoutPage?.querySelector('[data-delete-address-modal]') as HTMLElement | null;
        if (!modal) return;
        modal.classList.add('hidden');
        document.body.style.overflow = '';
        this.pendingDeleteAddressIndex = null;
    }

    private confirmDeleteAddress(): void {
        if (this.pendingDeleteAddressIndex === null) return;
        const index = this.pendingDeleteAddressIndex;
        this.hideDeleteAddressModal();
        this.performDeleteAddress(index);
    }

    private performDeleteAddress(index: number): void {
        // Reset selected address index if the deleted address was selected
        if (this.selectedAddressIndex === index) {
            this.selectedAddressIndex = null;
        } else if (this.selectedAddressIndex !== null && this.selectedAddressIndex > index) {
            // Adjust index if a previous address was deleted
            this.selectedAddressIndex = this.selectedAddressIndex - 1;
        }

        const addresses = this.getSavedAddresses();
        addresses.splice(index, 1);
        this.saveAddressesToStorage(addresses);
        this.loadSavedAddresses();
        
        // Update deliver button state
        this.updateDeliverButtonState();
    }

    private saveAddress(): void {
        const editingIndex = (this as any).editingAddressIndex;

        // Don't save if a saved address is currently selected in normal (non-edit) flow
        if (this.selectedAddressIndex !== null && (editingIndex === undefined || editingIndex === null)) {
            return;
        }

        const addresses = this.getSavedAddresses();
        const addressData = {
            name: this.deliveryForm.name,
            email: this.deliveryForm.email,
            phone: `${this.deliveryForm.phonePrefix} ${this.deliveryForm.phone}`,
            secondaryPhone: this.getFormattedSecondaryPhone() || undefined,
            address: this.deliveryForm.address,
            city: this.deliveryForm.city,
            country: this.deliveryForm.country,
            state: this.deliveryForm.country === 'India' ? this.deliveryForm.state : '',
            stateInput: this.deliveryForm.country !== 'India' ? this.deliveryForm.stateInput : '',
            pinCode: this.deliveryForm.pinCode
        };

        const addressExists = addresses.some(addr =>
            addr.name === addressData.name &&
            addr.email === addressData.email &&
            addr.phone === addressData.phone &&
            addr.secondaryPhone === addressData.secondaryPhone &&
            addr.address === addressData.address &&
            addr.city === addressData.city &&
            addr.country === addressData.country &&
            effectiveState(addr.country, addr.state ?? '', addr.stateInput ?? '') === effectiveState(addressData.country, addressData.state, addressData.stateInput) &&
            addr.pinCode === addressData.pinCode
        );

        if (addressExists) {
            return; // Address already exists, don't save duplicate
        }

        if (editingIndex !== undefined && editingIndex !== null) {
            // Update existing address
            addresses[editingIndex] = addressData;
            delete (this as any).editingAddressIndex;
        } else {
            // Add new address
            addresses.push(addressData);
        }

        this.saveAddressesToStorage(addresses);
    }

    private showAddressForm(): void {
        // Reset selected address index and form model
        this.selectedAddressIndex = null;
        this.deliveryForm = this.emptyDeliveryForm();

        // Hide saved addresses, show form
        const savedAddressesSection = this.checkoutPage?.querySelector('[data-saved-addresses-section]') as HTMLElement;
        const addressFormSection = this.checkoutPage?.querySelector('[data-address-form-section]') as HTMLElement;
        if (savedAddressesSection) savedAddressesSection.classList.add('hidden');
        if (addressFormSection) addressFormSection.classList.remove('hidden');

        this.syncDeliveryFormToFields();
        this.clearStateFields();

        // Clear all field errors
        const errorFields = this.checkoutPage?.querySelectorAll('[data-field-error]');
        errorFields?.forEach(errorField => {
            (errorField as HTMLElement).classList.add('hidden');
            (errorField as HTMLElement).textContent = '';
        });

        // Update radio buttons
        this.updateAddressRadioButtons();

        // Keep save checkbox checked by default (for new addresses)
        const saveAddressCheckbox = this.checkoutPage?.querySelector('[data-save-address-checkbox]') as HTMLInputElement;
        if (saveAddressCheckbox) saveAddressCheckbox.checked = true;

        // Clear editing index
        delete (this as any).editingAddressIndex;
        
        // Update deliver button state
        this.updateDeliverButtonState();
    }
}

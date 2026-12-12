import { ObjectId } from "mongodb";
import { getDb } from "../../db";
import { addItemToCart } from "./functions/add-item-to-cart";
import { applyOffer as applyOfferToCart, ApplyOfferLine } from "./functions/apply-offer";
import { removeCartItem, updateCartItem } from "./functions/update-cart-item";
import { calculateTax } from "./functions/calculate-tax";
import { calculateDeliveryFee } from "./functions/calculate-delivery-fee";
import { calculateHandlingFee } from "./functions/calculate-handling-fee";
import { calculateTotal } from "./functions/calculate-total";
import {
    applyCoupon,
    Coupon,
    eligiblityCheck,
    EligiblityCheckResult,
    fetchLatestCouponVersion,
    isPaymentMethodLimitActive,
    syncAllowedPaymentMethods,
} from "./functions/apply-coupon";
import { loadPaymentMethods, PaymentMethod } from "./functions/load-payment-methods";
import { createOrder, CustomerInfo } from "./functions/create-order";
import { reduceStock } from "./functions/reduce-stock";
import { getAvailableStock } from "./functions/get-available-stock";
import { calculateSavings } from "./functions/calculate-savings";
import { calculateAmountToFreeDelivery } from "./functions/calculate-amount-to-free-delivery";
import { calculateExpectedDelivery } from "./functions/calculate-expected-delivery";
import { annotateComboLimits } from "./functions/combo-quantity";
import { checkIsEmailRequired } from "./functions/check-is-email-required";
import { checkSecondaryPhone } from "./functions/check-secondary-phone";
import { ExpectedDeliveryResult } from "../../utils/get-expected-delivery";
import { getStoreCountry } from "../../lib/store-currency";

export type CustomerAddress = {
    name: string;
    email: string;
    phone: string;
    secondaryPhone?: string;
    address: string;
    city: string;
    country: string;
    state: string;
    pinCode: string;
}

export type AppliedCartOffer = {
    id: string;
    type: 'combo';
    offerId: string;
    name: string;
    comboPrice: number;
    discount: number;
    comboPriceIncludesTax?: boolean;
    comboQuantity?: number;
    pricingBasis?: number;
    saveAmount?: number;
    customerPays?: number;
    quantityCeiling?: number | null;
    quantityLimitMessage?: string | null;
}

export type CartItemObj = {
    id?: string,
    appliedOfferId?: string,
    offerLabel?: string,
    unitPrice?: number,
    unitPriceAtTheTimeOfAddingToCart?: number,
    productId: string,
    quantity: number
    extras: any
    customPrice?: number
    price: number
    lineAlerts: string[]
    name: string
    image?: string
    addedAt: Date,
    normalizedProduct: any
    gstRate?: 0,
    taxAmount?: number
    taxBreakdown?: {
        cgst: number,
        igst: number,
        sgst: number,
        total: number
    }
    taxInclusivePrice?: boolean
    hsnSacCode?: string
    beforeTaxPrice?: number,
    finalPriceAfterTax?: number,
    qtyMismatch?: boolean
    qtyMismatchMaxQty?: number
}

export type CartObj = {
    _id: ObjectId;
    siteId: string;
    items: CartItemObj[];
    total: number;
    subtotal: number;
    origin: string;
    totalTax: number;
    totalWithTax: number;
    deliveryFee: number;
    handlingFee: number;
    handlingFeeNotes: Array<{
        name: string;
        amount: number;
        note: string;
    }>;
    paymentFee?: number;
    paymentFeeDisabled?: boolean;
    type?: string;
    createdAt: Date;
    updatedAt: Date;
    totalWeightGrams?: number;
    deliveryLocation: {
        pincode: string;
        country: string;
    }
    customerAddress?: CustomerAddress;
    deliveryOptionsWithFees?: Array<{
        id: string;
        title: string;
        description: string;
        deliveryFee: number;
        expectedDeliveryDate: string;
    }>
    taxBreakdown?: {
        cgst: number;
        sgst: number;
        igst: number;
        total: number;
    };
    selectedDeliveryOptionId?: string;
    selectedPaymentMethodId?: string;
    selectedPrepaymentMethodId?: string;
    freeShippingApplied?: boolean;
    coupons?: Array<Coupon>
    offersApplied?: Array<AppliedCartOffer>
    /**
     * Payment methods this cart is limited to.
     * Empty/undefined = not limited. Non-empty = only these method ids.
     * Filled by coupons today; other offers can write the same field later.
     */
    paymentMethodsLimitedTo?: string[]
    discount?: number
    paymentMethods?: Array<PaymentMethod>
    amountDueNow?: number;
    payOnDeliveryAmount?: number;
    hasQtyMismatch?: boolean;
    trackerId?: string;
    sessionId?: string;
    savings?: number;
    amountToFreeDelivery?: number;
    freeDeliveryMinOrderValue?: number;
    expectedDelivery?: ExpectedDeliveryResult | null;
    isEmailRequired?: boolean;
    isSecondaryPhoneEnabled?: boolean;
    isSecondaryPhoneRequired?: boolean;
}

export class Cart {
    public data: CartObj;
    public cartView: boolean = false;

    private __storeSettings: any;
    public async getStoreSettings() {
        if (!this.__storeSettings) {
            const db = getDb();
            const storeSettingsCollection = db.collection('store-settings');
            this.__storeSettings = await storeSettingsCollection.findOne({ siteId: this.data.siteId });
        }

        return this.__storeSettings;

    }

    private __deliverySettings: any;
    public async getDeliverySettings() {
        if (!this.__deliverySettings) {
            const db = getDb();
            const deliverySettingsCollection = db.collection('delivery-settings');
            this.__deliverySettings = await deliverySettingsCollection.findOne({ siteId: this.data.siteId });
        }

        return this.__deliverySettings;

    }

    public async fetchLatestProductDetails(): Promise<Cart> {
        if (!this.data.siteId) {
            throw new Error('Site ID is required');
        }

        const allProductIds: any = this.data.items.reduce((acc: any, item: any) => {
            acc[item.productId] = true;
            return acc;
        }, {});

        const db = getDb();
        const productsCollection = db.collection('products');
        const products = await productsCollection.find({ _id: { $in: Object.keys(allProductIds).map((id: string) => ObjectId.createFromHexString(id)) } }).toArray();
        const storeSettings = await this.getStoreSettings();
        const currencySymbol = getStoreCountry(storeSettings?.countryData).currencySymbol;

        this.data.hasQtyMismatch = false;

        for (const cartItem of this.data.items) {
            cartItem.lineAlerts = [];
            cartItem.qtyMismatch = false;

            const product = products.find((p: any) => p._id.toString() === cartItem.productId);
            if (product) {
                cartItem.normalizedProduct = product;

                let latestProductPrice = (cartItem.normalizedProduct?.price ?? 0);

                if (cartItem.customPrice && !isNaN(cartItem.customPrice)) {
                    latestProductPrice = cartItem.customPrice;
                }

                cartItem.unitPrice = latestProductPrice;
                cartItem.price = latestProductPrice * (cartItem.quantity ?? 1);

                if (cartItem.unitPriceAtTheTimeOfAddingToCart !== undefined && cartItem.unitPrice !== undefined) {
                    if (cartItem.unitPriceAtTheTimeOfAddingToCart !== cartItem.unitPrice) {
                        cartItem.lineAlerts.push(
                            `The price of this item has changed since it was added to the cart. The old unit price was ${currencySymbol}${cartItem.unitPriceAtTheTimeOfAddingToCart} and the new price is ${currencySymbol}${cartItem.unitPrice}.`,
                        );
                    }
                }

                const availableStock = await getAvailableStock(cartItem.productId, cartItem.extras?.optionSlug);
                const minPurchaseQty =
                    this.data.type !== 'in-app-sale' &&
                    product.minPurchaseQtyEnabled === true &&
                    Number(product.minPurchaseQty) >= 1
                        ? Number(product.minPurchaseQty)
                        : 0;
                if (minPurchaseQty >= 1 && availableStock < minPurchaseQty) {
                    cartItem.qtyMismatch = true;
                    cartItem.qtyMismatchMaxQty = 0;
                    this.data.hasQtyMismatch = true;
                } else if (cartItem.quantity > availableStock) {
                    cartItem.qtyMismatch = true;
                    cartItem.qtyMismatchMaxQty = availableStock;
                    this.data.hasQtyMismatch = true;
                }
            }
        }

        return this;
    }

    async loadCart(id: string, full: boolean = false): Promise<Cart> {
        const db = getDb();
        const cartsCollection = db.collection('carts');
        const cart: any = await cartsCollection.findOne({ _id: ObjectId.createFromHexString(id) });
        if (!cart) {
            throw new Error('Cart not found');
        }

        this.data = cart;

        if (full === true) {
            await this.loadFull();
        }

        return this;
    }

    async loadFull(): Promise<Cart> {
        await fetchLatestCouponVersion(this);

        for (const coupon of this.data?.coupons ?? []) {
            coupon.totalDiscountApplied = 0;
        }

        await this.fetchLatestProductDetails();
        await this.initializeCoupons();
        await this.checkIsEmailRequired();
        await this.checkSecondaryPhone();
        await this.calculateTax();
        await annotateComboLimits(this);
        await this.calculateDeliveryFee();
        await this.calculateHandlingFee();
        await this.loadPaymentMethods();
        await this.calculateTotal();
        await this.calculateSavings();
        await this.calculateAmountToFreeDelivery();
        await this.calculateExpectedDelivery();

        let shouldSave = false;
        for (const coupon of this.data.coupons ?? []) {
            const isEligible = this.eligibleCoupons.find((c) => c.couponPayload.code === coupon.code);
            if (!isEligible) {
                this.data.coupons = this.data.coupons?.filter((c) => c.code !== coupon.code) ?? [];
                shouldSave = true;
            }
        }

        if (shouldSave === true) {
            syncAllowedPaymentMethods(this);
            await this.save();
        }

        return this;
    }

    async loadPaymentMethods(): Promise<Cart> {
        await loadPaymentMethods(this);
        return this;
    }

    async checkIsEmailRequired(): Promise<Cart> {
        await checkIsEmailRequired(this);
        return this;
    }

    async checkSecondaryPhone(): Promise<Cart> {
        await checkSecondaryPhone(this);
        return this;
    }

    async calculateTax(): Promise<Cart> {
        await calculateTax(this);
        return this;
    }

    async calculateDeliveryFee(): Promise<Cart> {
        await calculateDeliveryFee(this);
        return this;
    }

    async calculateHandlingFee(): Promise<Cart> {
        await calculateHandlingFee(this);
        return this;
    }

    async calculateTotal(): Promise<Cart> {
        await calculateTotal(this);
        return this;
    }

    async calculateSavings(): Promise<Cart> {
        await calculateSavings(this);
        return this;
    }

    async calculateAmountToFreeDelivery(): Promise<Cart> {
        await calculateAmountToFreeDelivery(this);
        return this;
    }

    async calculateExpectedDelivery(): Promise<Cart> {
        await calculateExpectedDelivery(this);
        return this;
    }

    async applyCoupon(code: string): Promise<Cart> {
        await applyCoupon(this, code);
        return this;
    }

    eligibleCoupons: Array<EligiblityCheckResult> = [];
    async initializeCoupons(): Promise<Cart> {
        this.eligibleCoupons = [];
        if (Array.isArray(this.data.coupons)) {
            for (const coupon of this.data.coupons) {
                const eligiblityCheckResult = await eligiblityCheck(this, coupon);
                if (eligiblityCheckResult.eligible === true) {
                    eligiblityCheckResult.couponPayload = coupon;
                    this.eligibleCoupons.push(eligiblityCheckResult);
                }
            }
        }
        return this;
    }

    async removeCoupon(code: string): Promise<Cart> {
        this.data.coupons = this.data.coupons?.filter((coupon: Coupon) => coupon.code !== code) ?? [];
        syncAllowedPaymentMethods(this);
        await this.save();
        return this;
    }

    async getNewCart(siteId: string, type?: 'temporary' | 'in-app-sale'): Promise<Cart> {
        const db = getDb();
        const cartsCollection = db.collection('carts');
        let cart = {
            siteId,
            items: [],
            total: 0,
            subtotal: 0,
            origin: '',
            totalTax: 0,
            totalWithTax: 0,
            deliveryFee: 0,
            handlingFee: 0,
            handlingFeeNotes: [],
            type,
            createdAt: new Date(),
            updatedAt: new Date(),
            deliveryLocation: null,
        };

        const result = await cartsCollection.insertOne(cart);
        this.data = {
            ...cart,
            _id: result.insertedId
        }
        return this;
    }

    async addItemToCart(
        productId: string,
        quantity: number,
        extras: any,
        customPrice?: number,
        ignoreMinPurchaseQty?: boolean,
    ): Promise<Cart> {
        const db = getDb();
        const productsCollection = db.collection('products');
        const product = await productsCollection.findOne({ _id: ObjectId.createFromHexString(productId) });
        if (!product) {
            throw new Error('Product not found');
        }
        
        if (!this.data?._id) {
            await this.getNewCart(String(product.siteId));
        }
        await addItemToCart(this, product, quantity, extras, customPrice, ignoreMinPurchaseQty);

        return this;
    }

    async updateCartItem(productId: string, quantity: number, extras: any, appliedOfferId?: string): Promise<Cart> {
        const db = getDb();
        const productsCollection = db.collection('products');
        const product = await productsCollection.findOne({ _id: ObjectId.createFromHexString(productId) });
        if (!product) {
            throw new Error('Product not found');
        }

        if (quantity > 0) {
            await updateCartItem(this, product, quantity, extras, appliedOfferId);
        } else {
            await this.removeCartItem(productId, extras, appliedOfferId);
        }
        

        return this;
    }

    async removeCartItem(productId: string, extras: any, appliedOfferId?: string): Promise<Cart> {
        await removeCartItem(this, productId, extras, appliedOfferId);
        return this;
    }

    async applyOffer(cartItemId: string, offerId: string, lines?: ApplyOfferLine[]): Promise<Cart> {
        await applyOfferToCart(this, cartItemId, offerId, lines);
        return this;
    }

    async updateCartInfo(customerAddress: CustomerAddress): Promise<Cart> {
        this.data.deliveryLocation = {
            pincode: customerAddress.pinCode,
            country: customerAddress.country,
        };

        this.data.customerAddress = customerAddress;

        await this.save();

        return this;
    }

    async updatePaymentMethod(paymentMethodId: string): Promise<Cart> {
        const methods = this.data.paymentMethods ?? [];
        const limitedTo = this.data.paymentMethodsLimitedTo ?? [];
        if (isPaymentMethodLimitActive(methods, limitedTo) && !limitedTo.includes(paymentMethodId)) {
            throw new Error('This payment method is not available with the applied coupon.');
        }
        this.data.selectedPaymentMethodId = paymentMethodId;
        await this.save();
        return this;
    }

    async updatePaymentFeeDisabled(disabled: boolean): Promise<Cart> {
        if (this.data.type !== 'in-app-sale') {
            throw new Error('Payment fee waiver is only available for in-app sales');
        }
        this.data.paymentFeeDisabled = disabled;
        await this.save();
        return this;
    }

    async updatePrepaymentMethod(prepaymentMethodId: string): Promise<Cart> {
        this.data.selectedPrepaymentMethodId = prepaymentMethodId;
        await this.save();
        return this;
    }

    async updateDeliveryOption(deliveryOptionId: string): Promise<Cart> {
        this.data.selectedDeliveryOptionId = deliveryOptionId;
        await this.save();
        return this;
    }

    async createOrder(orderNumber: string, orderStatus: string, directPaymentTransactionId?: string, customerNote?: string): Promise<any> {
        return await createOrder(this, orderNumber, orderStatus, directPaymentTransactionId, customerNote);
    }

    async reduceStock(): Promise<Cart> {
        await reduceStock(this);
        return this;
    }

    async clearCart(): Promise<Cart> {
        this.data = {
            _id: this.data._id,
            ...{
                siteId: this.data.siteId,
                items: [],
                total: 0,
                subtotal: 0,
                origin: '',
                totalTax: 0,
                totalWithTax: 0,
                deliveryFee: 0,
                handlingFee: 0,
                handlingFeeNotes: [],
                type: this.data.type,
                createdAt: new Date(),
                updatedAt: new Date(),
                deliveryLocation: null,
            } as CartObj
        }

        await this.save();

        return this;
    }

    async save() {
        if (!this.data) {
            throw new Error('Cart not found');
        }

        this.data.updatedAt = new Date();

        const db = getDb();
        const cartsCollection = db.collection('carts');
        await cartsCollection.replaceOne({ _id: this.data._id }, this.data);

        return this;
    }
}

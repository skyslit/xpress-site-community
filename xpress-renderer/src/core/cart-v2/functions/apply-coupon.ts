import { ObjectId } from "mongodb";
import { Cart } from "..";
import { getDb } from "../../../db";

export type CouponPaymentMethodId = 'cod' | 'razorpay' | 'upi';

export type Coupon = {
    _id: ObjectId;
    siteId: string;
    code: string;
    discountType: 'fixed' | 'percentage';
    applyOnTotal: boolean;
    discountAmount: number;
    hasMinOrder: boolean;
    minOrderValue: number | null;
    hasExpiry: boolean;
    expiresAt: string | null;
    usageType: 'multiple' | 'single';
    maxUses: number;
    productScope: 'custom' | 'all' | 'categories';
    categoryIds: string[];
    productIds: string[];
    usesCount: number;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
    totalDiscountApplied?: number;
    limitPaymentMethods?: boolean;
    allowedPaymentMethodIds?: CouponPaymentMethodId[];
}

export function getAllowedPaymentMethodIdsFromCoupons(coupons: Coupon[]): string[] {
    const ids = new Set<string>();
    for (const coupon of coupons) {
        if (!coupon.limitPaymentMethods) continue;
        for (const id of coupon.allowedPaymentMethodIds ?? []) {
            ids.add(id);
        }
    }
    return [...ids];
}

/** True when coupon allow-list should restrict payment methods. */
export function isPaymentMethodLimitActive(
    methods: { id: string }[],
    allowedIds: string[],
): boolean {
    return allowedIds.length > 0 && methods.length >= 2 && methods.some((m) => allowedIds.includes(m.id));
}

export function syncAllowedPaymentMethods(cart: Cart): void {
    const methods = cart.data.paymentMethods ?? [];
    let allowed = getAllowedPaymentMethodIdsFromCoupons(cart.data.coupons ?? []);

    // None of the allowed methods are active → no payment lock.
    if (allowed.length > 0 && !methods.some((m) => allowed.includes(m.id))) {
        allowed = [];
    }

    cart.data.paymentMethodsLimitedTo = allowed;

    const selected = cart.data.selectedPaymentMethodId;
    const selectedStillActive = Boolean(selected && methods.some((m) => m.id === selected));

    if (isPaymentMethodLimitActive(methods, allowed) && selected && !allowed.includes(selected)) {
        cart.data.selectedPaymentMethodId = methods.find((m) => allowed.includes(m.id))?.id;
    } else if (!selectedStillActive) {
        cart.data.selectedPaymentMethodId = methods[0]?.id;
    }
}

export type EligiblityCheckResult = {
    eligible: boolean;
    error: string | null;
    eligibleProductIds?: string[];
    couponPayload?: Coupon
}

export async function eligiblityCheck(cart: Cart, coupon: any): Promise<EligiblityCheckResult> {
    if (coupon.hasExpiry === true) {
        if (coupon.expiresAt) {
            const expiresAt = new Date(coupon.expiresAt);
            if (expiresAt < new Date()) {
                return {
                    eligible: false,
                    error: 'Coupon has expired. Please try a different coupon.',
                };
            }
        }
    }

    if (coupon.usageType === 'single' && coupon.usesCount >= 1) {
        return {
            eligible: false,
            error: 'Coupon usage limit has been reached',
        };
    }

    if (coupon.usageType === 'multiple' && coupon.maxUses != null && coupon.usesCount >= coupon.maxUses) {
        return {
            eligible: false,
            error: 'Coupon usage limit has been reached',
        };
    }

    const orderTotalValue = cart.data.items.reduce((acc, item) => acc + item.price, 0);
    if (coupon.hasMinOrder === true && coupon.minOrderValue != null && orderTotalValue < coupon.minOrderValue) {
        return {
            eligible: false,
            error: 'Minimum order value is not met, sub total of the order must be greater than or equal to the minimum order value',
        };
    }

    if (coupon.productScope === 'custom' && coupon.productIds.length > 0) {
        const eligibleProductIds = coupon.productIds.filter((productId: string) => cart.data.items.some((item: any) => item.productId === productId));
        if (eligibleProductIds.length > 0) {
            return {
                eligible: true,
                eligibleProductIds,
                error: null,
            };
        } else {
            return {
                eligible: false,
                error: 'Coupon is not applicable to the products in the cart',
            };
        }
    }
    
    if (coupon.productScope === 'categories' && coupon.categoryIds.length > 0) {
        const productIdsInCart = cart.data.items.map((item: any) => item.productId);
        const categoryProductIds = await getDb().collection('categoryProducts').find({
            siteId: cart.data.siteId,
            categoryId: { $in: coupon.categoryIds },
            productId: { $in: productIdsInCart },
        }).project({ productId: 1 }).toArray();

        if (categoryProductIds.length > 0) {
            return {
                eligible: true,
                eligibleProductIds: categoryProductIds.reduce<string[]>((acc: string[], item: any) => {
                    acc.push(String(item.productId));
                    return acc; 
                }, []),
                error: null,
            }
        } else {
            return {
                eligible: false,
                error: 'Coupon is not applicable to the products in the cart',
            };
        }
    }

    return {
        eligible: true,
        error: null
    }
}

export async function calculateDiscountAmount(coupon: Coupon, value: number): Promise<number> {
    let discount = 0;
    if (coupon.discountType === 'fixed') {
        discount = Math.min(coupon.discountAmount, value);
    } else if (coupon.discountType === 'percentage') {
        const percentage = Math.min(coupon.discountAmount, 100);
        const discountAmount = (value * percentage) / 100;
        discount = Math.min(discountAmount, value);
    }

    return discount;
}

export async function fetchLatestCouponVersion(cart: Cart): Promise<Cart> {
    const allCouponCodeIds = cart.data.coupons?.map((c) => c._id.toString()) ?? [];
    const db = getDb();
    const couponsCollection = db.collection('store-coupons');
    const coupons = await couponsCollection.find({
        siteId: cart.data.siteId,
        _id: { $in: allCouponCodeIds.map((id) => ObjectId.createFromHexString(id)) },
        active: { $ne: false },
    }).toArray();

    for (let i = 0; i < allCouponCodeIds.length; i++) {
        const couponCodeId = allCouponCodeIds[i];
        const coupon: any = coupons.find((c) => c._id.toString() === couponCodeId);
        if (coupon) {
            cart.data.coupons[i] = coupon;
        } else {
            delete cart.data.coupons[i];
        }
    }

    cart.data.coupons = (cart.data.coupons ?? []).filter(Boolean);
    syncAllowedPaymentMethods(cart);

    return cart;
}

export async function applyCoupon(cart: Cart, code: string): Promise<Cart> {
    const db = getDb();
    const couponsCollection = db.collection('store-coupons');
    const coupon: any = await couponsCollection.findOne({
        siteId: cart.data.siteId,
        code: code.toUpperCase(),
        active: { $ne: false },
    });

    if (!coupon) {
        throw new Error('Coupon not found.');
    }

    if (!Array.isArray(cart.data.coupons)) {
        cart.data.coupons = [];
    }

    const eligiblityCheckResult = await eligiblityCheck(cart, coupon);

    if (eligiblityCheckResult.eligible === false) {
        throw new Error(eligiblityCheckResult.error);
    }

    cart.data.coupons.push(coupon);
    syncAllowedPaymentMethods(cart);

    await cart.save();

    return cart;
}
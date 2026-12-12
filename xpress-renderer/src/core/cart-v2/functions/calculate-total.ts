import { Cart } from "..";
import { roundNumber } from "../utils/round-amount";
import { calculateDiscountAmount } from "./apply-coupon";

export async function calculateTotal(cart: Cart) {
    cart.data.totalWithTax = roundNumber(
        cart.data.subtotal + cart.data.totalTax + cart.data.deliveryFee + cart.data.handlingFee
    );
    cart.data.total = roundNumber(cart.data.totalWithTax);

    let selectedPaymentId = null;
    let selectedMethod = null;
    if (cart.cartView === false) {
        selectedPaymentId = cart.data.selectedPaymentMethodId;
        selectedMethod = selectedPaymentId
            ? cart.data.paymentMethods?.find((m) => m.id === selectedPaymentId)
            : null;
        const extraChargeEnabled = selectedMethod?.extraChargeEnabled;
        if (extraChargeEnabled === true && cart.data.paymentFeeDisabled !== true) {
            const extraChargeType = selectedMethod?.extraChargeType;
            const extraChargeValue = selectedMethod?.extraChargeValue;
            if (extraChargeType === 'fixed') {
                cart.data.paymentFee = extraChargeValue;
            } else if (extraChargeType === 'percentage') {
                cart.data.paymentFee = roundNumber((cart.data.totalWithTax * extraChargeValue) / 100);
            }
        }
    }

    cart.data.totalWithTax = roundNumber(cart.data.totalWithTax + cart.data.paymentFee);
    cart.data.total = roundNumber(cart.data.totalWithTax);

    let totalDiscount = 0;

    // Combo savings are already taken off each line before GST.
    for (const applied of cart.data.offersApplied ?? []) {
        applied.discount = 0;
    }

    const coupons = cart.eligibleCoupons.filter((c) => c.couponPayload.applyOnTotal === true);
    for (const coupon of coupons) {
        let totalOfEligibleItems = 0;

        if (coupon?.eligibleProductIds?.length > 0) {
            totalOfEligibleItems = cart.data.items.reduce((acc, item) => {
                if (coupon.eligibleProductIds?.includes(item.productId)) {
                    return acc + item.finalPriceAfterTax;
                }
    
                return acc;
            }, 0);
        } else {
            totalOfEligibleItems = cart.data.total;
        }

        const discountAmount = await calculateDiscountAmount(coupon.couponPayload, totalOfEligibleItems);
        totalDiscount += discountAmount;
        
        const couponObj = cart.data.coupons.find((c) => c.code === coupon.couponPayload.code);
        if (couponObj) {
            couponObj.totalDiscountApplied += discountAmount;
        }
    }

    cart.data.discount = roundNumber(Math.min(totalDiscount, cart.data.total));
    cart.data.totalWithTax = cart.data.totalWithTax - cart.data.discount;
    cart.data.total = cart.data.totalWithTax;

    cart.data.amountDueNow = 0;
    cart.data.payOnDeliveryAmount = cart.data.totalWithTax;

    if (cart.cartView === false) {
        if (selectedPaymentId === 'cod') {
            if (selectedMethod?.prePaymentEnabled === true && cart.data.type !== 'in-app-sale') {
                const prePaymentType = selectedMethod?.prePaymentType;
                const prePaymentValue = Number(selectedMethod?.prePaymentValue);
                if (Number.isFinite(prePaymentValue) && prePaymentValue > 0) {
                    let amountDueNow = 0;
                    if (prePaymentType === 'fixed') {
                        amountDueNow = Math.min(cart.data.totalWithTax, prePaymentValue);
                    } else if (prePaymentType === 'percentage') {
                        const prePaymentAmount = roundNumber((cart.data.totalWithTax * prePaymentValue) / 100);
                        amountDueNow = Math.min(cart.data.totalWithTax, prePaymentAmount);
                    }
                    if (amountDueNow > 0) {
                        cart.data.amountDueNow = roundNumber(amountDueNow);
                        cart.data.payOnDeliveryAmount = roundNumber(cart.data.totalWithTax - cart.data.amountDueNow);
                    }
                }
            } else {
                cart.data.amountDueNow = 0;
                cart.data.payOnDeliveryAmount = cart.data.totalWithTax;
            }
        } else {
            cart.data.amountDueNow = cart.data.totalWithTax;
            cart.data.payOnDeliveryAmount = 0;
        }
    }
}
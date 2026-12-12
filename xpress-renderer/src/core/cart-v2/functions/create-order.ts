import { Cart } from "..";
import { getDb } from "../../../db";
import { snapshotOrderDigitalAssets } from "../../../lib/order-digital-assets";
import { roundNumber } from "../utils/round-amount";

export type CustomerInfo = {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    country: string;
    state: string;
    pinCode: string;
    directPaymentTransactionId?: string
}

export async function createOrder(cart: Cart, orderNumber: string, orderStatus: string, directPaymentTransactionId?: string, customerNote?: string) {
    const paymentStatus = 'pending';
    const secondaryPhone = cart.data.isSecondaryPhoneEnabled ? cart.data.customerAddress?.secondaryPhone : undefined;
    const order: any = {
        siteId: cart.data.siteId,
        orderNumber: orderNumber,
        cartId: String(cart.data._id),
        coupons: cart.data.coupons,
        cartType: cart.data.type,
        origin: cart.data.origin,
        customerNote: customerNote || '',
        customerInfo: {
            name: cart.data.customerAddress?.name,
            email: cart.data.customerAddress?.email,
            phone: cart.data.customerAddress?.phone,
            ...(secondaryPhone ? { secondaryPhone } : {}),
        },
        deliveryAddress: {
            name: cart.data.customerAddress?.name,
            address: cart.data.customerAddress?.address,
            city: cart.data.customerAddress?.city,
            country: cart.data.customerAddress?.country,
            state: cart.data.customerAddress?.state,
            pinCode: cart.data.customerAddress?.pinCode,
            phone: cart.data.customerAddress?.phone,
            ...(secondaryPhone ? { secondaryPhone } : {}),
        },
        paymentMethod: {
            type: cart.data.selectedPaymentMethodId,
            name: cart.data.paymentMethods?.find((m) => m.id === cart.data.selectedPaymentMethodId)?.name,
            details: null,
            transactionId: directPaymentTransactionId ?? null,
            ...(cart.data.selectedPaymentMethodId === 'cod' &&
            Number(cart.data.amountDueNow ?? 0) > 0 &&
            cart.data.selectedPrepaymentMethodId
                ? {
                      prepaymentMethod: {
                          type: cart.data.selectedPrepaymentMethodId,
                          name:
                              cart.data.paymentMethods?.find(
                                  (m) => m.id === cart.data.selectedPrepaymentMethodId
                              )?.name || cart.data.selectedPrepaymentMethodId,
                      },
                  }
                : {}),
        },
        items: [
            ...cart.data.items.map((item) => {
                const unitPrice = item.appliedOfferId
                    ? roundNumber((item.beforeTaxPrice ?? 0) / (item.quantity || 1))
                    : item.unitPrice;
                return {
                    productId: item.productId,
                    quantity: item.quantity,
                    extras: item.extras,
                    price: item.price,
                    unitPrice,
                    name: item.name,
                    image: item.image,
                    addedAt: item.addedAt,
                    isDigital: item.normalizedProduct.isDigital === true,
                    normalizedProduct: item.normalizedProduct,
                    hsnSacCode: item.hsnSacCode,
                    gstRate: item.gstRate,
                    taxInclusivePrice: item.taxInclusivePrice,
                    beforeTaxPrice: item.beforeTaxPrice,
                    taxAmount: item.taxAmount,
                    finalPriceAfterTax: item.finalPriceAfterTax,
                    taxBreakdown: item.taxBreakdown,
                    ...(item.appliedOfferId
                        ? { appliedOfferId: item.appliedOfferId, offerLabel: item.offerLabel }
                        : {}),
                }
            })
        ],
        ...(cart.data.offersApplied?.length
            ? {
                  offersApplied: cart.data.offersApplied.map((entry) => ({
                      id: entry.id,
                      type: entry.type,
                      offerId: entry.offerId,
                      name: entry.name,
                      comboPrice: entry.comboPrice,
                      discount: entry.discount,
                  })),
              }
            : {}),
        pricing: {
            subtotal: cart.data.subtotal,
            shipping: cart.data.deliveryFee,
            deliveryFee: cart.data.deliveryFee,
            handlingFee: cart.data.handlingFee,
            handlingFeeNotes: cart.data.handlingFeeNotes ?? [],
            paymentFee: cart.data.paymentFee,
            tax: cart.data.totalTax,
            totalTax: cart.data.totalTax,
            total: cart.data.total,
            totalWithTax: cart.data.totalWithTax,
            amountDueNow: cart.data.amountDueNow,
            payOnDeliveryAmount: cart.data.payOnDeliveryAmount,
            discount: cart.data.discount,
            couponCode: cart.data.coupons?.length > 0 ? cart.data.coupons[0]?.code : null,
        },
        gstBreakdown: cart.data.taxBreakdown,
        status: orderStatus,
        paymentStatus,
        invoiceGenerated: true,
        offlineOrder: false,
        orderDate: new Date(),
        confirmedDate: null,
        shippedDate: null,
        deliveredDate: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deliveryMeta: {
            deliveryOptionId: cart.data.selectedDeliveryOptionId,
            deliveryOptionTitle: cart.data.deliveryOptionsWithFees?.find((d) => d.id === cart.data.selectedDeliveryOptionId)?.title,
            totalWeightGrams: cart.data.totalWeightGrams ?? 0
        },
        version: '2',
        trackerId: cart.data.trackerId || null,
        sessionId: cart.data.sessionId || null,
    }

    const db = getDb();
    const ordersCollection = db.collection('orders');
    const result = await ordersCollection.insertOne(order);
    order._id = result.insertedId;

    await snapshotOrderDigitalAssets(order);

    return order;
}
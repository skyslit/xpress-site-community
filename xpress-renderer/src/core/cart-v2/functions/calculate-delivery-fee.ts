import { Cart } from "..";
import { getExpectedDelivery } from "../../../utils/get-expected-delivery";
import { getStoreCountry } from "../../../lib/store-currency";
import { roundNumber } from "../utils/round-amount";

function toExpectedDeliveryDateString(date: Date | null): string | null {
    if (!date) return null;
    return date.toISOString().slice(0, 10);
}

type DeliveryZone = 'withinDistrict' | 'withinState' | 'outOfState';

type DeliveryOption = {
    id: string;
    title: string;
    description: string;
    offerFreeDelivery: boolean;
    minOrderValue: number;
    enabled: boolean;
    expectedDeliveryDays: number;
    hideExpectedDeliveryEta: boolean;
    conditionalRates: Array<{
        isBaseFare: boolean;
        withinDistrict: number;
        withinState: number;
        outOfState: number;
        lowerRangeGrams: number;
        upperRangeGrams: number;
    }>
}

function getWeightInGrams(value: { weight: number, unit: string }) {
    switch (value.unit) {
        case 'kg':
            return value.weight; // because value is already in grams
        case 'gm':
            return value.weight;
        default:
            return 0;
    }
}

async function getDeliveryZone(storePinCode: string, buyerPinCode: string): Promise<DeliveryZone> {
    const { default: postalcodes } = await import('postalcodes-india');
    const storeInfo = postalcodes.find(storePinCode);
    const buyerInfo = postalcodes.find(buyerPinCode);

    const storeState = storeInfo?.state;
    const buyerState = buyerInfo?.state;
    const storeDistrict = storeInfo?.district;
    const buyerDistrict = buyerInfo?.district;

    if (storeDistrict === buyerDistrict) {
        return 'withinDistrict';
    }

    if (storeState === buyerState) {
        return 'withinState';
    }

    return 'outOfState';
}

function calculateDomesticFare(deliveryOption: DeliveryOption, totalWeightGrams: number, totalOrderValue: number, zone: DeliveryZone): { 
    deliveryFee: number } {
    const { conditionalRates, offerFreeDelivery, minOrderValue, expectedDeliveryDays } = deliveryOption;


    if (offerFreeDelivery === true) {
        if (totalOrderValue >= minOrderValue) {
            return {
                deliveryFee: 0
            }
        }
    }

    let deliveryFee = 0;
    if (conditionalRates?.length > 1) {
        for (const rate of conditionalRates) {
            if (rate.isBaseFare === true) {
                deliveryFee = rate[zone] || 0;
                continue;
            }
            
            if (totalWeightGrams < 1) {
                break;
            }

            deliveryFee = rate[zone] || 0;

            if (totalWeightGrams > rate.lowerRangeGrams && totalWeightGrams <= rate.upperRangeGrams) {
                break;
            }
        }

        return {
            deliveryFee
        }
    } else {
        const baseFare = conditionalRates[0];
        return {
            deliveryFee: baseFare[zone] || 0
        }
    }
}

export async function calculateDeliveryFee(cart: Cart): Promise<Cart> {
    const deliverySettings = await cart.getDeliverySettings();
    if (!deliverySettings) {
        return cart;
    }

    const storeSettings = await cart.getStoreSettings();
    const countryData = storeSettings?.countryData;
    const hasCountryCode = String(countryData?.countryCode || '').trim().length > 0;
    const storeCountry = getStoreCountry(
        hasCountryCode ? countryData : (deliverySettings?.storeAddress ?? countryData),
    );
    const isIndiaStore = storeCountry.isIndia;
    const orderValue = cart.data.subtotal;
    const buyerCountry = String(cart.data.deliveryLocation?.country ?? '').trim().toLowerCase();
    const storeCode = String(countryData?.countryCode || '').trim().toLowerCase() || 'in';
    const storeName = String(countryData?.countryName || '').trim().toLowerCase() || (storeCode === 'in' ? 'india' : '');
    const isInternationalDelivery =
        buyerCountry !== '' && buyerCountry !== storeCode && buyerCountry !== storeName;
    let enabledOptions: DeliveryOption[] = [];

    cart.data.totalWeightGrams = 0;
    cart.data.deliveryOptionsWithFees = [];
    cart.data.freeShippingApplied = false;

    const items = cart.data.items;
    const isAllDigital =
        items.length > 0 &&
        items.every((item) => item.normalizedProduct?.isDigital === true);
    if (isAllDigital) {
        cart.data.deliveryFee = 0;
        cart.data.selectedDeliveryOptionId = undefined;
        return cart;
    }

    let selectedPlan: any = null;
    if (cart.cartView === false) {
        if (isInternationalDelivery === true) {
            enabledOptions = deliverySettings?.deliveryOptions?.filter((option: any) => option?.enabled === true);
            if (deliverySettings?.internationalOption?.disableInternationalDelivery === true) {
                // Do nothing
            } else {
                const offerFreeDelivery = deliverySettings?.internationalOption?.offerFreeDelivery === true;
                const minOrderValue = deliverySettings?.internationalOption?.minOrderValue || 0;
                let deliveryFee = deliverySettings?.internationalOption?.internationalFee || 0;
                const expectedDeliveryDays = deliverySettings?.internationalOption?.expectedDeliveryDays;
                const hideExpectedDeliveryEta = deliverySettings?.internationalOption?.hideExpectedDeliveryEta === true;
                let expectedDeliveryDate: string = null;

                if (!hideExpectedDeliveryEta && typeof expectedDeliveryDays === 'number') {
                    expectedDeliveryDate = toExpectedDeliveryDateString(
                        getExpectedDelivery(new Date(), { expectedDeliveryDays }).expectedDeliveryDate,
                    );
                }


                if (offerFreeDelivery === true) {
                    if (orderValue >= minOrderValue) {
                        deliveryFee = 0;
                        cart.data.freeShippingApplied = true;
                    }
                }

                cart.data.deliveryOptionsWithFees = [
                    {
                        id: 'international',
                        title: 'International Delivery',
                        description: 'International delivery for your order',
                        deliveryFee,
                        expectedDeliveryDate
                    }
                ];
                cart.data.selectedDeliveryOptionId = 'international';
                cart.data.deliveryFee = deliveryFee;
            }
        } else if (cart.data.deliveryLocation?.pincode) {
            // Non-India: no postal zone math — fee is always withinDistrict (single fee per weight tier)
            const zone: DeliveryZone = isIndiaStore
                ? await getDeliveryZone(
                    deliverySettings?.storeAddress?.pincode,
                    cart.data.deliveryLocation?.pincode,
                )
                : 'withinDistrict';

            enabledOptions = deliverySettings?.deliveryOptions?.filter((option: any) => option?.enabled === true);

            cart.data.totalWeightGrams = cart.data.items.reduce((acc, item) => {
                if (item.normalizedProduct?.isDigital === true) {
                    return acc;
                }
                if (!isNaN(item.normalizedProduct?.weightAndDimensions?.weight)) {
                    return acc + roundNumber((getWeightInGrams(item.normalizedProduct?.weightAndDimensions) * item.quantity));
                }
                return acc;
            }, 0);

            if (enabledOptions?.length > 0) {
                for (const option of enabledOptions) {
                    const fareResult = calculateDomesticFare(option, cart.data.totalWeightGrams, orderValue, zone);
                    if (fareResult) {
                        let expectedDeliveryDate: any;

                        if (option.hideExpectedDeliveryEta !== true) {
                            expectedDeliveryDate = toExpectedDeliveryDateString(
                                getExpectedDelivery(new Date(), option).expectedDeliveryDate,
                            );
                        }

                        cart.data.deliveryOptionsWithFees.push({
                            id: option?.id,
                            title: option?.title,
                            description: option?.description,
                            deliveryFee: fareResult.deliveryFee,
                            expectedDeliveryDate
                        })
                    }
                }
            }

            if (cart.data.deliveryOptionsWithFees?.length === 1) {
                cart.data.selectedDeliveryOptionId = cart.data.deliveryOptionsWithFees[0]?.id;
            } else {
                if (!cart.data.selectedDeliveryOptionId || !cart.data.deliveryOptionsWithFees.some((option) => option.id === cart.data.selectedDeliveryOptionId)) {
                    const primaryOption = enabledOptions.find((option: { isDefault?: boolean; id?: string }) => option?.isDefault === true);
                    const primaryInFees = primaryOption?.id
                        ? cart.data.deliveryOptionsWithFees.find((option) => option.id === primaryOption.id)
                        : undefined;
                    const freeDeliveryOption = cart.data.deliveryOptionsWithFees.find((option) => option.deliveryFee === 0);
                    cart.data.selectedDeliveryOptionId =
                        primaryInFees?.id
                        ?? freeDeliveryOption?.id
                        ?? cart.data.deliveryOptionsWithFees[0]?.id;
                }
            }
        }

        selectedPlan = cart.data.deliveryOptionsWithFees.find((option) => option.id === cart.data.selectedDeliveryOptionId);
    }

    cart.data.deliveryFee = selectedPlan?.deliveryFee || 0;
    
    return cart;
}
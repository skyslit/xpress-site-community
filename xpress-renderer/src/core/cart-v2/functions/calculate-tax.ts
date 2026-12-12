import { ObjectId } from "mongodb";
import { Cart, CartItemObj, CartObj } from "..";
import { getDb } from "../../../db";
import { toPaise } from "../../../utils/combo-line-split";
import { getStoreCountry } from "../../../lib/store-currency";
import { sharedComboQuantity } from "./combo-quantity";
import { roundNumber } from "../utils/round-amount";
import { calculateDiscountAmount } from "./apply-coupon";

async function getStateFromPostalCode(pinCode: string) {
    const { default: postalcodes } = await import('postalcodes-india');
    return postalcodes.find(pinCode);
}

function evalTax(price: number, rate: number, inclusive: boolean): number {
    let result = 0;
    if (inclusive === true) {
        let beforeTaxPrice = price / (1 + (rate / 100));
        result = roundNumber(price - beforeTaxPrice);
    } else {
        result = roundNumber(price * (rate / 100));
    }

    if (isNaN(result)) {
        return 0;
    }
    
    return result;
}

function evalTaxSplit(taxAmount: number): number {
    return roundNumber(taxAmount / 2);
}

function applyTaxAmounts(cartItem: CartItemObj, taxAmount: number) {
    if (cartItem.taxInclusivePrice === true) {
        cartItem.taxAmount = taxAmount;
        cartItem.beforeTaxPrice = cartItem.price - taxAmount;
        cartItem.finalPriceAfterTax = cartItem.price;
    } else {
        cartItem.taxAmount = taxAmount;
        cartItem.finalPriceAfterTax = cartItem.price + taxAmount;
    }
}

function calculateFlatTax(cartItem: CartItemObj) {
    const taxAmount = evalTax(cartItem.price, cartItem.gstRate, cartItem.taxInclusivePrice);
    cartItem.taxBreakdown = {
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: taxAmount,
    };
    applyTaxAmounts(cartItem, taxAmount);
}

async function calculateGst(cartItem: CartItemObj, cartObj: CartObj, taxSettings: any) {
    const merchantState: string = String(taxSettings.selectedState).toLowerCase();

    // Default, assume both are in same state
    let customerState: string = merchantState;

    if (cartObj?.deliveryLocation?.pincode) {
        const locationInfo = await getStateFromPostalCode(cartObj?.deliveryLocation?.pincode);
        if (locationInfo?.state) {
            customerState = String(locationInfo?.state).toLowerCase();
        }
    }

    const isIGST = merchantState !== customerState;
    const taxAmount = evalTax(cartItem.price, cartItem.gstRate, cartItem.taxInclusivePrice);

    if (isIGST === true) {
        cartItem.taxBreakdown = {
            cgst: 0,
            sgst: 0,
            igst: taxAmount,
            total: taxAmount,
        }
    } else {
        const split = evalTaxSplit(taxAmount);
        cartItem.taxBreakdown = {
            cgst: split,
            sgst: split,
            igst: 0,
            total: taxAmount,
        }
    }

    applyTaxAmounts(cartItem, taxAmount);
}

async function applyItemTax(
    cartItem: CartItemObj,
    cartObj: CartObj,
    taxSettings: any,
    isIndiaStore: boolean,
) {
    if (isIndiaStore) {
        await calculateGst(cartItem, cartObj, taxSettings);
    } else {
        calculateFlatTax(cartItem);
    }
}

function assignItemTax(cartItem: CartItemObj, taxSettings: any) {
    cartItem.gstRate = taxSettings?.defaultGstRate ?? 0;
    cartItem.hsnSacCode = taxSettings?.defaultHsnSac ?? '';
    cartItem.taxInclusivePrice = taxSettings?.taxInclusive ?? false;
    cartItem.finalPriceAfterTax = 0;
    cartItem.taxBreakdown = {
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: 0,
    };

    if (cartItem.normalizedProduct?.useProductTaxSettings === true) {
        if (!isNaN(cartItem.normalizedProduct?.gstRate)) {
            cartItem.gstRate = cartItem.normalizedProduct?.gstRate ?? 0;
        }
        if (typeof cartItem.normalizedProduct?.priceIncludesTax === 'boolean') {
            cartItem.taxInclusivePrice = cartItem.normalizedProduct?.priceIncludesTax ?? false;
        }
        if (cartItem?.normalizedProduct?.hsnSacCode) {
            cartItem.hsnSacCode = cartItem?.normalizedProduct?.hsnSacCode ?? '';
        }
    }

    if (taxSettings?.gstEnabled !== true) {
        cartItem.gstRate = 0;
        cartItem.taxInclusivePrice = false;
        cartItem.hsnSacCode = '';
        cartItem.taxBreakdown = {
            cgst: 0,
            sgst: 0,
            igst: 0,
            total: 0,
        };
    }
}

function lineBasis(item: CartItemObj, includesTax: boolean): number {
    const price = roundNumber(item.price ?? 0);
    const rate = item.gstRate ?? 0;
    const inclusive = item.taxInclusivePrice === true;
    if (!(rate > 0)) return price;
    if (includesTax) {
        if (inclusive) return price;
        return roundNumber(price + roundNumber(price * (rate / 100)));
    }
    if (!inclusive) return price;
    return roundNumber(Math.max(0, price - evalTax(price, rate, true)));
}

function catalogPriceForPayable(target: number, rate: number, inclusive: boolean): number {
    if (!(rate > 0) || inclusive) return roundNumber(target);
    const price = roundNumber(target / (1 + rate / 100));
    const tax = roundNumber(price * (rate / 100));
    const drift = roundNumber(target - roundNumber(price + tax));
    return roundNumber(Math.max(0, price + drift));
}

type IncludeTaxGroup = {
    items: CartItemObj[];
    targetPaise: number;
    offerPrices: number[];
};

async function applyComboLinePrices(cart: Cart): Promise<IncludeTaxGroup[]> {
    const applied = cart.data.offersApplied ?? [];
    if (applied.length === 0) return [];
    const ids = applied
        .map((entry) => entry.offerId)
        .filter((id) => typeof id === 'string' && ObjectId.isValid(id));
    const docs = ids.length === 0
        ? []
        : await getDb().collection('store-offers').find({
            _id: { $in: ids.map((id) => new ObjectId(id)) },
        }).toArray();
    const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
    const groups: IncludeTaxGroup[] = [];

    for (const entry of applied) {
        const members = cart.data.items.filter((item) => item.appliedOfferId === entry.id);
        if (members.length === 0) continue;
        const doc = typeof entry.offerId === 'string' ? byId.get(entry.offerId) : undefined;
        const includesTax = doc ? doc.comboPriceIncludesTax !== false : true;
        const comboPrice = typeof entry.comboPrice === 'number' && Number.isFinite(entry.comboPrice) ? entry.comboPrice : 0;
        const quantity = sharedComboQuantity(members);
        for (const item of members) {
            if ((item.quantity ?? 1) === quantity) continue;
            const unit = item.unitPrice ?? item.normalizedProduct?.price ?? 0;
            item.quantity = quantity;
            item.price = roundNumber(Number(unit) * quantity);
        }
        const basePaise = members.map((item) => toPaise(lineBasis(item, includesTax)));
        const basisPaise = basePaise.reduce((sum, value) => sum + value, 0);
        const comboTotal = roundNumber(comboPrice * quantity);
        const targetPaise = toPaise(comboTotal);
        entry.comboQuantity = quantity;
        entry.comboPriceIncludesTax = includesTax;
        entry.pricingBasis = basisPaise / 100;
        entry.saveAmount = 0;
        if (targetPaise < 0 || targetPaise > basisPaise) continue;

        const offerProducts = Array.isArray(doc?.products) ? doc.products : [];
        const savedUnitByProduct = new Map<string, number>();
        for (const row of offerProducts) {
            if (!row || typeof row !== 'object') continue;
            const productId = (row as { productId?: unknown }).productId;
            const comboLinePrice = (row as { comboLinePrice?: unknown }).comboLinePrice;
            if (typeof productId !== 'string' || typeof comboLinePrice !== 'number') continue;
            savedUnitByProduct.set(productId, comboLinePrice);
        }
        const keptPaise = members.map((item, index) => {
            const unit = savedUnitByProduct.get(item.productId);
            if (unit == null) return null;
            const asPaise = toPaise(roundNumber(unit * quantity));
            if (asPaise > basePaise[index]) return null;
            return asPaise;
        });
        if (
            keptPaise.some((value) => value == null) ||
            keptPaise.reduce((sum, value) => sum + (value ?? 0), 0) !== targetPaise
        ) {
            continue;
        }
        entry.saveAmount = roundNumber(Math.max(0, entry.pricingBasis - comboTotal));

        const offerPrices = members.map((item, index) => {
            const kept = (keptPaise[index] as number) / 100;
            if (includesTax) {
                item.price = catalogPriceForPayable(kept, item.gstRate ?? 0, item.taxInclusivePrice === true);
            } else {
                item.price = kept;
                item.taxInclusivePrice = false;
            }
            return item.price;
        });
        if (includesTax) groups.push({ items: members, targetPaise, offerPrices });
    }
    return groups;
}

function addExclusiveTaxResidual(item: CartItemObj, residual: number, isIndiaStore: boolean) {
    item.taxAmount = roundNumber((item.taxAmount ?? 0) + residual);
    item.finalPriceAfterTax = roundNumber((item.finalPriceAfterTax ?? 0) + residual);
    if (!item.taxBreakdown) return;
    if (isIndiaStore) {
        if (item.taxBreakdown.cgst === 0 && item.taxBreakdown.sgst === 0) {
            item.taxBreakdown.igst = roundNumber((item.taxBreakdown.igst ?? 0) + residual);
        } else {
            item.taxBreakdown.sgst = roundNumber((item.taxBreakdown.sgst ?? 0) + residual);
        }
    }
    item.taxBreakdown.total = item.taxAmount;
}

export async function calculateTax(cart: Cart) {
    const storeSettings = await cart.getStoreSettings();

    const taxSettings = storeSettings?.taxSettings;
    const isIndiaStore = getStoreCountry(storeSettings?.countryData).isIndia;

    for (const cartItem of cart.data.items) {
        assignItemTax(cartItem, taxSettings);
    }
    const includeTaxGroups = await applyComboLinePrices(cart);

    for (const cartItem of cart.data.items) {
        const matchingCoupons = cart.eligibleCoupons.filter((e) => {
            if (e.couponPayload?.productScope === 'all') {
                return true;
            }

            if (Array.isArray(e.eligibleProductIds)) {
                if (e.eligibleProductIds.includes(cartItem.productId)) {
                    return true;
                }
            }
            return false;
        }).filter((c) => c.couponPayload.applyOnTotal === false);

        cartItem.beforeTaxPrice = cartItem.price;

        for (const coupon of matchingCoupons) {
            const discountAmount = await calculateDiscountAmount(coupon.couponPayload, cartItem.beforeTaxPrice);
            const newPrice = Math.max(0, cartItem.price - discountAmount);
            
            const couponObj = cart.data.coupons.find((c) => c.code === coupon.couponPayload.code);
            if (couponObj) {
                if (typeof couponObj.totalDiscountApplied !== 'number') {
                    couponObj.totalDiscountApplied = 0;
                }

                couponObj.totalDiscountApplied += cartItem.price - newPrice;
            }

            cartItem.price = newPrice;
            cartItem.beforeTaxPrice = newPrice;
        }

        await applyItemTax(cartItem, cart.data, taxSettings, isIndiaStore);
    }

    for (const group of includeTaxGroups) {
        const unchanged = group.items.every((item, index) => roundNumber(item.price) === roundNumber(group.offerPrices[index] ?? item.price));
        if (!unchanged) continue;
        const paid = roundNumber(group.items.reduce((sum, item) => sum + (item.finalPriceAfterTax ?? 0), 0));
        const residual = roundNumber(group.targetPaise / 100 - paid);
        if (!residual) continue;
        const lastExclusive = [...group.items].reverse().find((item) => item.taxInclusivePrice !== true);
        const last = lastExclusive ?? group.items[group.items.length - 1];
        if (!last) continue;
        if (last.taxInclusivePrice === true) {
            last.price = roundNumber(last.price + residual);
            await applyItemTax(last, cart.data, taxSettings, isIndiaStore);
        } else {
            addExclusiveTaxResidual(last, residual, isIndiaStore);
        }
    }

    for (const entry of cart.data.offersApplied ?? []) {
        const members = cart.data.items.filter((item) => item.appliedOfferId === entry.id);
        entry.customerPays = roundNumber(members.reduce((sum, item) => sum + (item.finalPriceAfterTax ?? 0), 0));
    }

    cart.data.subtotal = roundNumber(cart.data.items.reduce((acc: number, item: CartItemObj) => acc + item.beforeTaxPrice, 0));
    cart.data.totalTax = roundNumber(cart.data.items.reduce((acc: number, item: CartItemObj) => acc + item.taxAmount, 0));
    
    return cart;
}
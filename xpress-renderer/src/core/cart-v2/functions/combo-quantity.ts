import { ObjectId } from 'mongodb';
import type { Cart, CartItemObj } from '..';
import { getDb } from '../../../db';
import { quantityForOption } from '../utils/cart-line';
import { getAvailableStock } from './get-available-stock';

export type ComboOfferLimits = {
    maxQuantityPerOrder: number | null;
    maxOrderQuantity: number | null;
    unitsSold: number;
};

type ReservedUnits = { offerId: string; quantity: number };

export function positiveLimit(value: unknown): number | null {
    return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

export function sharedComboQuantity(members: Array<{ quantity?: number }>): number {
    const quantities = members.map((item) => {
        const qty = Math.floor(Number(item.quantity));
        return Number.isFinite(qty) && qty > 0 ? qty : 1;
    });
    return quantities.length > 0 ? Math.min(...quantities) : 1;
}

/** Remaining combo units; null = unlimited (field unset). Includes 0 (sold out). */
export function remainingOrderQuantity(value: unknown): number | null {
    if (value === undefined || value === null) return null;
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

export function limitsFromOffer(doc: Record<string, unknown> | undefined): ComboOfferLimits {
    const unitsSold = typeof doc?.unitsSold === 'number' && Number.isFinite(doc.unitsSold) ? Math.max(0, doc.unitsSold) : 0;
    return {
        maxQuantityPerOrder: positiveLimit(doc?.maxQuantityPerOrder),
        maxOrderQuantity: remainingOrderQuantity(doc?.maxOrderQuantity),
        unitsSold,
    };
}

export function otherComboUnits(cart: Cart, offerId: string, exceptApplicationId: string): number {
    let total = 0;
    for (const entry of cart.data.offersApplied ?? []) {
        if (entry.offerId !== offerId || entry.id === exceptApplicationId) continue;
        const members = cart.data.items.filter((item) => item.appliedOfferId === entry.id);
        if (members.length > 0) total += sharedComboQuantity(members);
    }
    return total;
}

export async function loadOfferDocs(offerIds: string[]): Promise<Map<string, Record<string, unknown>>> {
    const ids = [...new Set(offerIds.filter((id) => ObjectId.isValid(id)))];
    if (ids.length === 0) return new Map();
    const docs = await getDb().collection('store-offers').find({
        _id: { $in: ids.map((id) => new ObjectId(id)) },
    }).toArray();
    return new Map(docs.map((doc) => [String(doc._id), doc as Record<string, unknown>]));
}

async function memberRoom(cart: Cart, item: CartItemObj): Promise<number> {
    try {
        const available = await getAvailableStock(item.productId, item.extras?.optionSlug);
        if (!Number.isFinite(available)) return Number.POSITIVE_INFINITY;
        const others = quantityForOption(cart.data.items, item.productId, item.extras, item);
        return Math.max(0, available - others);
    } catch {
        return 0;
    }
}

/** Highest quantity this combo card can take, including its current units. */
export async function comboQuantityCeiling(
    cart: Cart,
    offerId: string,
    applicationId: string,
    members: CartItemObj[],
    limits: ComboOfferLimits,
): Promise<number> {
    const other = otherComboUnits(cart, offerId, applicationId);
    let ceiling = Number.POSITIVE_INFINITY;
    if (limits.maxQuantityPerOrder != null) {
        ceiling = Math.min(ceiling, Math.max(0, limits.maxQuantityPerOrder - other));
    }
    if (limits.maxOrderQuantity != null) {
        ceiling = Math.min(ceiling, Math.max(0, limits.maxOrderQuantity - other));
    }
    for (const item of members) {
        ceiling = Math.min(ceiling, await memberRoom(cart, item));
    }
    return ceiling;
}

export function comboLimitMessage(
    quantity: number,
    ceiling: number,
    limits: ComboOfferLimits,
    otherUnits: number,
    stockCeiling: number,
): string | null {
    if (!(quantity >= ceiling) || !Number.isFinite(ceiling)) return null;
    const perOrderRoom = limits.maxQuantityPerOrder == null
        ? Number.POSITIVE_INFINITY
        : Math.max(0, limits.maxQuantityPerOrder - otherUnits);
    const totalRoom = limits.maxOrderQuantity == null
        ? Number.POSITIVE_INFINITY
        : Math.max(0, limits.maxOrderQuantity - otherUnits);
    const offerRoom = Math.min(perOrderRoom, totalRoom);
    if (offerRoom > stockCeiling) return null;
    if (perOrderRoom <= totalRoom && limits.maxQuantityPerOrder != null) {
        return `Maximum ${limits.maxQuantityPerOrder} per order`;
    }
    if (limits.maxOrderQuantity != null) {
        const left = limits.maxOrderQuantity;
        return left <= 0 ? 'This combo is sold out' : `Only ${left} of this combo left`;
    }
    return null;
}

export function comboOverLimitMessage(ceiling: number): string {
    if (ceiling < 1) return 'This combo is sold out. Remove it to continue.';
    return `Please reduce this combo to ${ceiling}.`;
}

export async function annotateComboLimits(cart: Cart): Promise<void> {
    const applied = cart.data.offersApplied ?? [];
    if (applied.length === 0) return;
    const docs = await loadOfferDocs(applied.map((entry) => entry.offerId));
    for (const entry of applied) {
        const members = cart.data.items.filter((item) => item.appliedOfferId === entry.id);
        if (members.length === 0) continue;
        const limits = limitsFromOffer(docs.get(entry.offerId));
        const other = otherComboUnits(cart, entry.offerId, entry.id);
        let stockCeiling = Number.POSITIVE_INFINITY;
        for (const item of members) {
            stockCeiling = Math.min(stockCeiling, await memberRoom(cart, item));
        }
        const ceiling = await comboQuantityCeiling(cart, entry.offerId, entry.id, members, limits);
        const quantity = sharedComboQuantity(members);
        entry.quantityCeiling = Number.isFinite(ceiling) ? ceiling : null;
        entry.quantityLimitMessage = comboLimitMessage(quantity, ceiling, limits, other, stockCeiling);
        if (Number.isFinite(ceiling) && quantity > ceiling) {
            cart.data.hasQtyMismatch = true;
            const message =
                stockCeiling < 1
                    ? 'One or more products in this combo are out of stock. Remove the combo to continue.'
                    : comboOverLimitMessage(ceiling);
            for (const item of members) {
                if (!item.lineAlerts.includes(message)) item.lineAlerts.push(message);
            }
        }
    }
}

export async function assertComboCanBeApplied(cart: Cart, offer: Record<string, unknown>): Promise<void> {
    const offerId = String(offer._id ?? '');
    const limits = limitsFromOffer(offer);
    const other = otherComboUnits(cart, offerId, '');
    if (limits.maxQuantityPerOrder != null && other + 1 > limits.maxQuantityPerOrder) {
        throw new Error(`Maximum ${limits.maxQuantityPerOrder} per order`);
    }
    if (limits.maxOrderQuantity != null && other + 1 > limits.maxOrderQuantity) {
        throw new Error(limits.maxOrderQuantity <= 0 ? 'This combo is sold out' : 'Only a limited number of this combo are left');
    }
}

/** Combo lines ignore member product min-purchase qty (combo unit is always 1+). */
function minPurchaseFloor(_cart: Cart, _members: CartItemObj[]): number {
    return 1;
}

export async function updateComboQuantity(cart: Cart, applicationId: string, quantity: number): Promise<void> {
    const members = cart.data.items.filter((item) => item.appliedOfferId === applicationId);
    if (members.length === 0) throw new Error('Item not found in cart');
    const entry = (cart.data.offersApplied ?? []).find((row) => row.id === applicationId);
    if (!entry) throw new Error('Item not found in cart');

    const docs = await loadOfferDocs([entry.offerId]);
    const limits = limitsFromOffer(docs.get(entry.offerId));
    const ceiling = await comboQuantityCeiling(cart, entry.offerId, applicationId, members, limits);
    const current = sharedComboQuantity(members);
    const floor = minPurchaseFloor(cart, members);

    let resolved = quantity;
    if (quantity > current) {
        if (Number.isFinite(ceiling) && quantity > ceiling) {
            const other = otherComboUnits(cart, entry.offerId, applicationId);
            let stockCeiling = Number.POSITIVE_INFINITY;
            for (const item of members) stockCeiling = Math.min(stockCeiling, await memberRoom(cart, item));
            throw new Error(comboLimitMessage(ceiling, ceiling, limits, other, stockCeiling) || comboOverLimitMessage(ceiling));
        }
    } else if (current > ceiling) {
        resolved = Math.max(1, quantity);
    } else if (quantity < floor) {
        resolved = floor;
    }

    for (const item of members) {
        const unit = item.unitPrice ?? item.normalizedProduct?.price ?? 0;
        item.quantity = resolved;
        item.price = Number((resolved * unit).toFixed(2));
        item.lineAlerts = [];
    }
    await cart.save();
}

function unitsByOffer(
    entries: Array<{ id: string; offerId: string }>,
    items: Array<{ appliedOfferId?: string; quantity?: number }>,
): ReservedUnits[] {
    const totals = new Map<string, number>();
    for (const entry of entries) {
        if (!ObjectId.isValid(entry.offerId)) continue;
        const members = items.filter((item) => item.appliedOfferId === entry.id);
        if (members.length === 0) continue;
        const quantity = sharedComboQuantity(members);
        totals.set(entry.offerId, (totals.get(entry.offerId) ?? 0) + quantity);
    }
    return [...totals.entries()].map(([offerId, quantity]) => ({ offerId, quantity }));
}

async function changeUnitsSold(siteId: string, offerId: string, quantity: number, enforceCap: boolean): Promise<boolean> {
    const col = getDb().collection('store-offers');
    const id = { _id: new ObjectId(offerId), siteId };

    if (enforceCap) {
        const limited = await col.updateOne(
            { ...id, maxOrderQuantity: { $gte: quantity } },
            { $inc: { unitsSold: quantity, maxOrderQuantity: -quantity } },
        );
        if (limited.matchedCount > 0) return true;
        const unlimited = await col.updateOne(
            {
                ...id,
                $or: [{ maxOrderQuantity: { $exists: false } }, { maxOrderQuantity: null }],
            },
            { $inc: { unitsSold: quantity } },
        );
        return unlimited.matchedCount > 0;
    }

    const limited = await col.updateOne(
        {
            ...id,
            unitsSold: { $gte: quantity },
            maxOrderQuantity: { $gte: 0 },
        },
        { $inc: { unitsSold: -quantity, maxOrderQuantity: quantity } },
    );
    if (limited.matchedCount > 0) return true;
    const unlimited = await col.updateOne(
        {
            ...id,
            unitsSold: { $gte: quantity },
            $or: [{ maxOrderQuantity: { $exists: false } }, { maxOrderQuantity: null }],
        },
        { $inc: { unitsSold: -quantity } },
    );
    return unlimited.matchedCount > 0;
}

/** Apply combo inventory (with product stock). Rolls back if a later offer in the same order cannot fit. */
export async function reserveComboUnits(cart: Cart): Promise<ReservedUnits[]> {
    const reserved: ReservedUnits[] = [];
    const groups = unitsByOffer(cart.data.offersApplied ?? [], cart.data.items);
    try {
        for (const group of groups) {
            const ok = await changeUnitsSold(String(cart.data.siteId), group.offerId, group.quantity, true);
            if (!ok) throw new Error('This combo is no longer available in the requested quantity');
            reserved.push(group);
        }
    } catch (error) {
        await releaseReservedUnits(String(cart.data.siteId), reserved);
        throw error;
    }
    return reserved;
}

export async function releaseReservedUnits(siteId: string, reserved: ReservedUnits[]): Promise<void> {
    for (const group of [...reserved].reverse()) {
        await changeUnitsSold(siteId, group.offerId, group.quantity, false);
    }
}

export async function releaseOrderComboUnits(order: any): Promise<void> {
    const siteId = typeof order?.siteId === 'string' ? order.siteId : '';
    if (!siteId) return;
    const entries = (Array.isArray(order.offersApplied) ? order.offersApplied : [])
        .filter((entry) => typeof entry.id === 'string' && typeof entry.offerId === 'string')
        .map((entry) => ({ id: entry.id as string, offerId: entry.offerId as string }));
    const items = (order.items ?? []).map((item) => ({
        appliedOfferId: item.appliedOfferId,
        quantity: item.quantity ?? 1,
    }));
    await releaseReservedUnits(siteId, unitsByOffer(entries, items));
}

import { ObjectId } from 'mongodb';
import { getDb } from '../../../db';
import { Cart, CartItemObj } from '..';
import { getAvailableStock } from './get-available-stock';
import { InsufficientStockError } from '../errors/insufficient-stock-error';
import { roundNumber } from '../utils/round-amount';
import { newCartItemId, quantityForOption } from '../utils/cart-line';
import { assertComboCanBeApplied, sharedComboQuantity, updateComboQuantity } from './combo-quantity';

export type ApplyOfferLine = {
    productId: string;
    extras?: Record<string, unknown>;
};

function isEnded(value: unknown): boolean {
    if (!value) return false;
    const parsed = value instanceof Date ? value : new Date(String(value));
    return !Number.isNaN(parsed.getTime()) && parsed.getTime() <= Date.now();
}

function hasMultipleOptions(product: any): boolean {
    return product?.hasProductOptions === true
        && Array.isArray(product.productOptions)
        && product.productOptions.length > 1;
}

/** Build the extras a companion line stores, in the same shape the storefront add-to-cart sends. */
function resolveCompanionExtras(product: any, requested: Record<string, unknown> | undefined): Record<string, unknown> {
    const extras: Record<string, unknown> = {};
    const name = typeof product.name === 'string' ? product.name : 'this product';

    if (hasMultipleOptions(product)) {
        const slug = typeof requested?.optionSlug === 'string' ? requested.optionSlug : '';
        const option = product.productOptions.find((opt: any) => opt?.slug === slug);
        const optionTitleKey = typeof product.productOptionTitle === 'string' && product.productOptionTitle.trim()
            ? product.productOptionTitle
            : 'Size';
        if (!slug || !option) {
            throw new Error(`Select a ${optionTitleKey.toLowerCase()} for ${name}`);
        }
        extras.optionSlug = slug;
        extras[optionTitleKey] = typeof option.title === 'string' ? option.title : slug;
    }

    const customisation = typeof requested?.customisation === 'string' ? requested.customisation.trim() : '';
    if (product.isCustomisable === true && product.isDigital !== true) {
        if (product.customisationRequired === true && !customisation) {
            const label = typeof product.customisationLabel === 'string' && product.customisationLabel.trim()
                ? product.customisationLabel
                : 'customisation details';
            throw new Error(`Enter ${label.toLowerCase()} for ${name}`);
        }
        if (customisation) extras.customisation = customisation;
    }

    return extras;
}

function lineFromProduct(product: any, extras: Record<string, unknown>, appliedOfferId: string, offerLabel: string): CartItemObj {
    const unitPrice = typeof product.price === 'number' ? product.price : 0;
    return {
        id: newCartItemId(),
        productId: product._id.toString(),
        quantity: 1,
        extras,
        price: roundNumber(unitPrice),
        unitPrice,
        unitPriceAtTheTimeOfAddingToCart: unitPrice,
        lineAlerts: [],
        name: product.name,
        image: product.images?.[0] || null,
        addedAt: new Date(),
        normalizedProduct: product,
        appliedOfferId,
        offerLabel,
    };
}

export async function applyOffer(cart: Cart, cartItemId: string, offerId: string, lines: ApplyOfferLine[] = []): Promise<Cart> {
    if (!cartItemId || !offerId) {
        throw new Error('Cart item and offer are required');
    }
    if (!ObjectId.isValid(offerId)) {
        throw new Error('Invalid offer id');
    }

    const source = cart.data.items.find((item) => item.id === cartItemId);
    if (!source) {
        throw new Error('Cart item not found');
    }
    if (source.appliedOfferId) {
        throw new Error('This item already has an offer');
    }

    const db = getDb();
    const offer = await db.collection('store-offers').findOne({
        _id: new ObjectId(offerId),
        siteId: cart.data.siteId,
    });
    if (!offer || offer.type !== 'combo' || offer.enabled === false || isEnded(offer.endsAt)) {
        throw new Error('This offer cannot be applied');
    }

    const existing = (cart.data.offersApplied ?? []).find(
        (entry) => entry.offerId === offerId && entry.type === 'combo',
    );
    if (existing) {
        const members = cart.data.items.filter((item) => item.appliedOfferId === existing.id);
        await updateComboQuantity(cart, existing.id, sharedComboQuantity(members) + 1);
        return cart;
    }

    await assertComboCanBeApplied(cart, offer as Record<string, unknown>);

    const offerProducts = Array.isArray(offer.products) ? offer.products : [];
    const memberIds = offerProducts
        .map((line) => line && typeof line === 'object' ? String((line as { productId?: unknown }).productId ?? '') : '')
        .filter((id) => ObjectId.isValid(id));
    if (!memberIds.includes(source.productId)) {
        throw new Error('This item is not part of the offer');
    }

    const requestedById = new Map<string, Record<string, unknown> | undefined>();
    for (const line of Array.isArray(lines) ? lines : []) {
        if (line && typeof line.productId === 'string') {
            requestedById.set(line.productId, line.extras && typeof line.extras === 'object' ? line.extras : undefined);
        }
    }

    // Validate every companion before touching the cart so a failure applies nothing.
    const companionIds = [...new Set(memberIds.filter((id) => id !== source.productId))];
    const companions: Array<{ product: any; extras: Record<string, unknown> }> = [];
    for (const productId of companionIds) {
        const product = await db.collection('products').findOne({
            _id: new ObjectId(productId),
            siteId: cart.data.siteId,
        });
        if (!product) {
            throw new Error('A product in this offer is no longer available');
        }
        const extras = resolveCompanionExtras(product, requestedById.get(productId));
        const availableStock = await getAvailableStock(productId, extras.optionSlug as string | undefined);
        if (quantityForOption(cart.data.items, productId, extras) + 1 > availableStock) {
            throw new InsufficientStockError(`Insufficient stock for ${product.name || 'a product in this offer'}`, availableStock);
        }
        companions.push({ product, extras });
    }

    const offerName = typeof offer.name === 'string' && offer.name.trim() ? offer.name.trim() : 'Offer';
    const comboPrice = typeof offer.comboPrice === 'number' && Number.isFinite(offer.comboPrice) ? offer.comboPrice : 0;
    const applicationId = newCartItemId();

    // Only one unit joins the combo; any extra quantity stays on the plain line.
    let target = source;
    if ((source.quantity ?? 1) > 1) {
        const unitPrice = source.unitPrice ?? source.normalizedProduct?.price ?? 0;
        source.quantity -= 1;
        source.price = roundNumber(source.quantity * unitPrice);
        target = {
            id: newCartItemId(),
            productId: source.productId,
            quantity: 1,
            extras: { ...(source.extras || {}) },
            customPrice: source.customPrice,
            price: roundNumber(unitPrice),
            unitPrice,
            unitPriceAtTheTimeOfAddingToCart: source.unitPriceAtTheTimeOfAddingToCart ?? unitPrice,
            lineAlerts: [],
            name: source.name,
            image: source.image,
            addedAt: new Date(),
            normalizedProduct: source.normalizedProduct,
        };
        cart.data.items.push(target);
    }

    if (!target.id) target.id = newCartItemId();
    target.appliedOfferId = applicationId;
    target.offerLabel = offerName;

    for (const { product, extras } of companions) {
        cart.data.items.push(lineFromProduct(product, extras, applicationId, offerName));
    }

    if (!Array.isArray(cart.data.offersApplied)) cart.data.offersApplied = [];
    cart.data.offersApplied.push({
        id: applicationId,
        type: 'combo',
        offerId: String(offer._id),
        name: offerName,
        comboPrice,
        discount: 0,
    });

    await cart.save();
    return cart;
}

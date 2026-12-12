import { Request, Response } from 'express';
import { getRequestSource } from '../../utils/get-request-source';
import { getSiteFromHost } from '../../repo';
import { Cart } from '.';
import { InsufficientStockError } from './errors/insufficient-stock-error';
import { isCouponStop, logCaught, setLogSite } from '../../lib/story-log';

const setCartIdCookie = (res: Response, cartId: string) => {
    res.cookie('cartId', cartId, {
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });
}

// Helper to get cartId from cookie
function getCartIdFromCookie(req: Request): string | null {
    return (req as any).cookies?.cartId || null;
}

function resolveCartView(req: Request): boolean {
    return req.body?.disableCartView !== true;
}

export async function createCartV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        const cart = new Cart();
        await cart.getNewCart(siteId, req.body?.type);

        setCartIdCookie(res, String(cart.data._id));

        return res.json({
            cartId: cart.data._id,
            cart: cart.data,
        });
    } catch (e) {
        logCaught('Start cart failed', e);
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function clearCartV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);

        if (!siteId || !cartId) {
            return res.status(400).json({ error: 'Missing required fields' });
        }


        const cart = new Cart();
        await cart.loadCart(cartId);

        await cart.clearCart();

        await cart.loadFull();

        return res.json({
            success: true,
            cart: cart.data,
        });
    }
    catch (e) {
        logCaught('Clear cart failed', e, { cartId: req.query.cartId || req.body?.cartId });
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function getCartV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);
        const noDeliveryFee = req.query.noDeliveryFee === 'true';

        if (!siteId || !cartId) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const cart = new Cart();

        cart.cartView = noDeliveryFee;

        await cart.loadCart(cartId, true);

        return res.json({
            success: true,
            cart: cart.data,
        });
    } catch (e) {
        logCaught('Get cart failed', e, { cartId: req.query.cartId || req.body?.cartId });
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function addItemToCartV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);
        const { productId, quantity, extras, customPrice, ignoreMinPurchaseQty } = req.body;

        if (!siteId || !productId || !quantity) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const cart = new Cart();

        if (cartId) {
            await cart.loadCart(cartId);
        }

        cart.cartView = resolveCartView(req);

        await cart.addItemToCart(productId, quantity, extras, customPrice, ignoreMinPurchaseQty === true);

        setCartIdCookie(res, String(cart.data._id));

        await cart.loadFull();

        return res.json({
            success: true,
            cart: cart.data,
        });
    } catch (e) {
        logCaught('Add to cart failed', e, {
            cartId: req.query.cartId || req.body?.cartId,
            productId: req.body?.productId,
        }, { level: e instanceof InsufficientStockError ? 'warn' : 'error' });
        if (e instanceof InsufficientStockError) {
            return res.status(400).json({ message: e.message, availableStock: e.availableStock, error: 'Insufficient stock' });
        }
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function applyOfferV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        const cartId = req.query.cartId || req.body?.cartId || getCartIdFromCookie(req);
        const { cartItemId, offerId, lines } = req.body ?? {};

        if (!siteId || !cartId || !cartItemId || !offerId) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const cart = new Cart();
        await cart.loadCart(String(cartId));
        cart.cartView = resolveCartView(req);
        await cart.applyOffer(String(cartItemId), String(offerId), Array.isArray(lines) ? lines : []);
        await cart.loadFull();

        return res.json({
            success: true,
            cart: cart.data,
        });
    } catch (e) {
        logCaught('Apply offer failed', e, {
            cartId: req.query.cartId || req.body?.cartId,
            offerId: req.body?.offerId,
        }, { level: e instanceof InsufficientStockError ? 'warn' : 'error' });
        if (e instanceof InsufficientStockError) {
            return res.status(400).json({ message: e.message, availableStock: e.availableStock, error: 'Insufficient stock' });
        }
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function updateCartItemV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);
        const { productId, quantity, extras, appliedOfferId } = req.body;

        if (!siteId || !productId || quantity === undefined) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const cart = new Cart();

        if (cartId) {
            await cart.loadCart(cartId);
        }

        cart.cartView = resolveCartView(req);

        await cart.updateCartItem(productId, quantity, extras, typeof appliedOfferId === 'string' && appliedOfferId ? appliedOfferId : undefined);

        await cart.loadFull();

        return res.json({
            success: true,
            cart: cart.data,
        });
    } catch (e) {
        logCaught('Update cart item failed', e, {
            cartId: req.query.cartId || req.body?.cartId,
            productId: req.body?.productId,
        }, { level: e instanceof InsufficientStockError ? 'warn' : 'error' });
        if (e instanceof InsufficientStockError) {
            return res.status(400).json({ message: e.message, availableStock: e.availableStock, error: 'Insufficient stock' });
        }
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function removeCartItemV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);
        const { productId, extras, appliedOfferId } = req.body;

        if (!siteId || !productId) {
            return res.status(400).json({ error: 'Missing required fields' });
        }
        
        const cart = new Cart();

        if (cartId) {
            await cart.loadCart(cartId);
        }

        cart.cartView = resolveCartView(req);

        await cart.removeCartItem(productId, extras, typeof appliedOfferId === 'string' && appliedOfferId ? appliedOfferId : undefined);

        await cart.loadFull();
        
        return res.json({
            success: true,
            cart: cart.data,
        });
    } catch (e) {
        logCaught('Remove cart item failed', e, {
            cartId: req.query.cartId || req.body?.cartId,
            productId: req.body?.productId,
        });
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function saveCheckoutContextV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);


        if (!cartId) {
            return res.status(400).json({ error: 'Cart not found' });
        }

        const { mode, customerAddress, deliveryOptionId, paymentMethodId, prepaymentMethodId, paymentFeeDisabled } = req.body;

        if (!siteId || !cartId) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const cart = new Cart();
        await cart.loadCart(cartId, true);

        switch (mode) {
            case 'update-location':
                await cart.updateCartInfo(customerAddress);
                break;
            case 'update-delivery-option':
                await cart.updateDeliveryOption(deliveryOptionId);
                break;
            case 'update-payment-method':
                await cart.updatePaymentMethod(paymentMethodId);
                break;
            case 'update-prepayment-method':
                await cart.updatePrepaymentMethod(prepaymentMethodId);
                break;
            case 'update-payment-fee-disabled':
                await cart.updatePaymentFeeDisabled(paymentFeeDisabled === true);
                break;
            default:
                return res.status(400).json({ error: 'Invalid mode' });
        }

        await cart.loadFull();

        return res.json({
            success: true,
            cart: cart.data,
        });
    }
    catch (e) {
        logCaught('Save checkout failed', e, {
            cartId: req.query.cartId || req.body?.cartId,
            mode: req.body?.mode,
        });
        return res.status(400).json({ message: (e as Error).message });
    }
}

export async function applyCouponV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);

        if (!siteId || !cartId) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const { code } = req.body;
        if (!code) {
            return res.status(400).json({ error: 'Code is required' });
        }

        const cart = new Cart();
        await cart.loadCart(cartId, true);

        await cart.applyCoupon(code);

        await cart.loadFull();

        return res.json({
            success: true,
            cart: cart.data,
        });
    }
    catch (e) {
        logCaught('Apply coupon failed', e, {
            cartId: req.query.cartId || req.body?.cartId,
            code: req.body?.code,
        }, { level: isCouponStop(e) ? 'warn' : 'error' });
        return res.status(400).json({ error: (e as Error).message });
    }
}

export async function removeCouponV2(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }

        const siteId = site._id.toString();
        setLogSite(siteId);
        let cartId = req.query.cartId || req.body.cartId || getCartIdFromCookie(req);

        if (!siteId || !cartId) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const { code } = req.body;
        if (!code) {
            return res.status(400).json({ error: 'Code is required' });
        }

        const cart = new Cart();
        await cart.loadCart(cartId, true);

        await cart.removeCoupon(code);

        await cart.loadFull();

        return res.json({
            success: true,
            cart: cart.data,
        });
    }
    catch (e) {
        logCaught('Remove coupon failed', e, {
            cartId: req.query.cartId || req.body?.cartId,
            code: req.body?.code,
        });
        return res.status(400).json({ error: (e as Error).message });
    }
}
import { Request, Response } from 'express';
import { getDb } from '../db';
import { ObjectId } from 'mongodb';
import { getSiteFromHost } from '../repo';
import * as productRepository from '../repositories/product-repository';
import { Cart } from '../core/cart-v2';
import { InsufficientStockError } from '../core/cart-v2/errors/insufficient-stock-error';
import { logCaught, setLogSite } from '../lib/story-log';

// Helper to get siteId from request
async function getSiteIdFromRequest(req: Request): Promise<string | null> {
    let siteId = null;
    
    const host = req.headers['host']?.split(':')[0];
    if (host) {
        const site = await getSiteFromHost(host);
        if (site) {
            siteId = site._id.toString();
        }
    }
    
    return siteId || null;
}

export type ApplyCouponToCartResult =
    | {
          ok: true;
          /** Full cart after unified checkout + coupon pipeline (for DB $set). */
          patched: any;
          pricedItems: any[];
          couponIds: string[];
          subtotalBeforeDiscount: number;
          subtotal: number;
          discount: number;
          totalTax: number;
          totalWithTax: number;
          finalPrice: number;
          total: number;
      }
    | { ok: false; status: number; error: string };

// GET - Buy Now: create a temporary cart and redirect to checkout
export async function buyNow(req: Request, res: Response) {
    let productSlug: string | undefined;
    let siteId: string | null = null;
    try {
        siteId = await getSiteIdFromRequest(req);
        setLogSite(siteId);
        const { productId } = req.params;
        const quantityParam = req.query.quantity as string | undefined;
        const optionSlug = req.query.optionSlug as string | undefined;
        const customisation = req.query.customisation as string | undefined;
        const sessionId = req.query.sid as string | undefined;
        const trackerId = req.query.trk as string | undefined;

        if (!siteId || !productId || !ObjectId.isValid(siteId) || !ObjectId.isValid(productId as string)) {
            return res.redirect(302, '/products');
        }

        const quantity = quantityParam ? (Number(quantityParam) || 1) : 1;

        const product = await productRepository.findById(productId as string, siteId as string);
        if (!product) {
            return res.redirect(302, '/products');
        }

        productSlug = product.slug;

        const extras: Record<string, string> = {};
        if (optionSlug && Array.isArray(product.productOptions)) {
            const option = product.productOptions.find((opt: any) => opt.slug === optionSlug);
            if (option) {
                extras.optionSlug = optionSlug;
                extras[product.productOptionTitle || 'Size'] = option.title;
            }
        }
        if (customisation) {
            extras.customisation = customisation.trim();
        }

        const cart = new Cart();
        await cart.getNewCart(siteId);
        (cart.data as any).type = 'temporary';

        await cart.addItemToCart(productId as string, quantity, extras);
        await cart.loadFull();
        await cart.save();

        const cartId = cart.data._id.toString();

        const db = getDb();

        // Track analytics for insta post
        try {
            if (trackerId) {
                const tracker = await db.collection('instagram-post-trackers').findOne({
                    _id: ObjectId.createFromHexString(trackerId),
                    siteId
                });

                if (tracker) {
                    const shouldTrackProduct = (tracker?.productIdsToLink || []).includes(productId);
                    if (shouldTrackProduct === true) {
                        const op = await db.collection('tracker_cart_interactions').updateOne({
                            trackerId,
                            sessionId
                        }, {
                            $setOnInsert: {
                                createdAt: new Date()
                            }
                        }, { upsert: true });

                        if (op.upsertedCount === 1) {
                            await db.collection('instagram-post-trackers').updateOne({
                                _id: ObjectId.createFromHexString(trackerId)
                            }, {
                                $inc: {
                                    uniqueCartInteractions: 1
                                }
                            });
                        }
                    }
                }
            }
        } catch (e) {
            logCaught('Buy now tracker failed', e, { productId, cartId }, { siteId });
        }

        if (sessionId) {
            try {
                const session = await db.collection('user_sessions').findOne({
                    _id: ObjectId.createFromHexString(sessionId)
                });

                const addedToCartAnalytics = db.collection('analytics_added_to_cart');
                const op = await addedToCartAnalytics.updateOne({
                    productId,
                    siteId,
                    sessionId
                }, {
                    $set: {
                        instagramUserName: session?.identity?.instagramUserName || null,
                        identified: session?.identity?.instagramUserName ? true : false
                    },
                    $setOnInsert: {
                        createdAt: new Date()
                    }
                }, { upsert: true });

                if (op.upsertedCount === 1) {
                    await db.collection('products').updateOne({
                        _id: ObjectId.createFromHexString(productId as string),
                        siteId
                    }, {
                        $inc: {
                            totalAddedToCart: 1
                        }
                    });
                }
            } catch (e) {
                logCaught('Buy now analytics failed', e, { productId, cartId }, { siteId });
            }
        }

        return res.redirect(302, '/checkout?cartId=' + encodeURIComponent(cartId));
    } catch (error) {
        logCaught('Buy now failed', error, {
            productId: req.params.productId,
        }, { level: error instanceof InsufficientStockError ? 'warn' : 'error', siteId });
        if (error instanceof InsufficientStockError) {
            const slug = productSlug ?? req.params.productId;
            return res.redirect(302, `/products/${encodeURIComponent(slug as string)}?error=insufficient_stock`);
        }
        return res.status(500).send('Something went wrong. Please try again.');
    }
}

import express from 'express';
import { z } from 'zod';
import { ObjectId } from 'mongodb';
import { xpressSecurity } from '@skyslit/xpress-defense';
import { getDb } from '../../db';
import {
    createStoreSite,
    resolveCanCreateSite,
    syncSubscription,
} from '../../services/site-creation';
import { cancelSiteSubscription } from '../../services/site-creation/cancel-subscription';
import { validateAndBuildStoreAddress } from '../../services/site-creation/validate-address';

const router = express.Router();

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
    { urlPath: '*', access: 'authenticated' },
]);

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: [] },
])

const requireOwnerSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

const BUSINESS_CATEGORIES = [
    'clothing-footwear',
    'womens-boutique',
    'jewellery',
    'skincare',
    'home-decor',
    'furniture',
    'perfume',
    'fitness',
    'other',
] as const;

const HOW_HEARD_OPTIONS = [
    'google-search',
    'instagram',
    'facebook',
    'youtube',
    'whatsapp',
    'friend-referral',
    'app-store',
    'other',
] as const;

const createStoreBodySchema = z.object({
    payload: z.object({
        companyName: z.string().min(1, 'companyName is required'),
        businessCategory: z.enum(BUSINESS_CATEGORIES),
        platform: z.string().nullable().optional(),
        deviceModel: z.string().nullable().optional(),
        storeAddress: z.unknown(),
        howHeardAboutUs: z.enum(HOW_HEARD_OPTIONS).optional(),
        howHeardAboutUsDetail: z.string().trim().max(200).optional(),
    }).superRefine((payload, ctx) => {
        if (payload.howHeardAboutUs === 'other' && !(payload.howHeardAboutUsDetail ?? '').trim()) {
            ctx.addIssue({
                code: 'custom',
                path: ['howHeardAboutUsDetail'],
                message: 'Please tell us more',
            });
        }
    }),
});

const siteIdBodySchema = z.object({
    siteId: z.string().min(1, 'siteId is required'),
});

const cancelSubscriptionBodySchema = z.object({
    siteId: z.string().min(1, 'siteId is required'),
    customerItemId: z.string().min(1, 'customerItemId is required'),
});

function getAccessContext(req: express.Request) {
    const payload = (req as any).__xpressAccessResult?.tokenPayload;
    return {
        userId: payload?.userId as string | undefined,
        email: payload?.email as string | undefined,
    };
}

function validationErrorMessage(error: z.ZodError): string {
    return error.issues[0]?.message ?? 'Invalid request';
}

router.get('/check-can-create', requireAuthenticatedUser, async (req, res) => {
    try {
        const { userId, email } = getAccessContext(req);

        if (!userId || !email) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const canCreate = await resolveCanCreateSite(userId, email);

        return res.json(canCreate);
    } catch (error) {
        console.error('Error checking canCreateSite:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/subscription-state', requireSiteAccess, async (req, res) => {
    try {
        const { userId } = getAccessContext(req);

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const siteId = req.query.siteId as string | undefined;
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        const subscriptionState = await xpressSecurity.subscriptions.getSubscriptionStateBySiteId(siteId);

        return res.json(subscriptionState);
    } catch (error) {
        console.error('Error fetching subscription state:', error);
        return res.status(500).json({ error: 'Failed to fetch subscription state' });
    }
});

router.post('/store', requireAuthenticatedUser, async (req, res) => {
    try {
        const { userId, email } = getAccessContext(req);

        if (!userId || !email) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const canCreate = await resolveCanCreateSite(userId, email);
        if (canCreate.canCreateSite === false) {
            return res.status(403).json({
                error:
                    canCreate.reason === 'owned_limit'
                        ? 'You can own up to 3 sites'
                        : 'You do not have access to create a site right now',
            });
        }

        const validationResult = createStoreBodySchema.safeParse(req.body);
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const { payload } = validationResult.data;

        const addressResult = await validateAndBuildStoreAddress(payload.storeAddress);
        if ('error' in addressResult) {
            return res.status(400).json({ error: addressResult.error });
        }

        const website = await createStoreSite(userId, payload, addressResult.storeAddress);

        return res.status(201).json(website);
    } catch (error) {
        console.error('Error creating store:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/live-status', requireOwnerSiteAccess, async (req, res) => {
    try {
        const { userId } = getAccessContext(req);

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const validationResult = siteIdBodySchema.safeParse(req.body);
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const { siteId } = validationResult.data;

        if (!ObjectId.isValid(siteId)) {
            return res.status(400).json({ error: 'Invalid siteId format' });
        }

        const result = await getDb().collection('sites').updateOne(
            { _id: new ObjectId(siteId) },
            { $set: { siteLaunched: true } },
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({ error: 'Site not found' });
        }

        return res.json({ success: true, message: 'Site live status updated' });
    } catch (error) {
        console.error('Error updating site live status:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/sync-subscription', requireOwnerSiteAccess, async (req, res) => {
    try {
        const { userId } = getAccessContext(req);

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const validationResult = siteIdBodySchema.safeParse(req.body ?? {});
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const { siteId } = validationResult.data;
        const success = await syncSubscription(siteId);

        if (!success) {
            return res.status(502).json({
                success: false,
                error: 'Failed to sync subscription with payment provider',
            });
        }

        return res.json({ success: true });
    } catch (error) {
        console.error('Error syncing subscription:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/cancel-subscription', requireOwnerSiteAccess, async (req, res) => {
    try {
        const { userId } = getAccessContext(req);

        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const validationResult = cancelSubscriptionBodySchema.safeParse(req.body);
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const result = await cancelSiteSubscription(
            validationResult.data.siteId,
            validationResult.data.customerItemId,
        );

        if (!result.success) {
            return res.status(result.status).json({ error: result.error });
        }

        return res.json({ success: true, message: result.message });
    } catch (error) {
        console.error('Error cancelling subscription:', error);
        return res.status(500).json({ error: 'Failed to cancel subscription' });
    }
});

export default router;

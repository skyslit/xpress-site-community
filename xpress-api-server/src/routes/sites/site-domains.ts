import express from 'express';
import { z } from 'zod';
import { xpressSecurity } from '@skyslit/xpress-defense';
import {
    addCustomDomain,
    deleteCustomDomain,
    getDomainRenewalAlert,
    updateSiteSlug,
    verifySiteDomains,
} from '../../services/site-domains';

const router = express.Router();

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

/** Soft alert on My Store — any site member may read it. */
const requireAnyMemberAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: [] },
])

const siteIdBodySchema = z.object({
    siteId: z.string().min(1, 'siteId is required'),
});

const addDomainBodySchema = siteIdBodySchema.extend({
    domain: z.string().min(1, 'domain is required'),
});

const deleteDomainBodySchema = siteIdBodySchema.extend({
    domain: z.string().min(1, 'domain is required'),
});

const updateSlugBodySchema = siteIdBodySchema.extend({
    slug: z.string().min(1, 'slug is required'),
});

function validationErrorMessage(error: z.ZodError): string {
    return error.issues[0]?.message ?? 'Invalid request';
}

router.post('/domains/add', requireSiteAccess, async (req, res) => {
    try {
        const validationResult = addDomainBodySchema.safeParse(req.body ?? {});
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const { siteId, domain } = validationResult.data;
        const result = await addCustomDomain(siteId, domain);

        if (!result.success) {
            return res.status(result.status).json({ error: result.error });
        }

        return res.json(result);
    } catch (error) {
        console.error('Error adding domain:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/domains/verify', requireSiteAccess, async (req, res) => {
    try {
        const validationResult = siteIdBodySchema.safeParse(req.body ?? {});
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const result = await verifySiteDomains(validationResult.data.siteId);
        return res.json(result);
    } catch (error) {
        console.error('Error verifying domains:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/domains/delete', requireSiteAccess, async (req, res) => {
    try {
        const validationResult = deleteDomainBodySchema.safeParse(req.body ?? {});
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const { siteId, domain } = validationResult.data;
        const result = await deleteCustomDomain(siteId, domain);

        if (!result.success) {
            return res.status(result.status).json({ error: result.error });
        }

        return res.json(result);
    } catch (error) {
        console.error('Error deleting domain:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/domains/slug', requireSiteAccess, async (req, res) => {
    try {
        const validationResult = updateSlugBodySchema.safeParse(req.body ?? {});
        if (!validationResult.success) {
            return res.status(400).json({ error: validationErrorMessage(validationResult.error) });
        }

        const { siteId, slug } = validationResult.data;
        const result = await updateSiteSlug(siteId, slug);

        if (!result.success) {
            return res.status(result.status).json({ error: result.error });
        }

        return res.json(result);
    } catch (error) {
        console.error('Error updating site slug:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/domains/renewal-alert', requireAnyMemberAccess, async (req, res) => {
    try {
        const siteId = req.query.siteId as string | undefined;
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        const result = await getDomainRenewalAlert(siteId);
        return res.json(result);
    } catch (error) {
        console.error('Error fetching domain renewal alert:', error);
        return res.status(500).json({ error: 'Failed to fetch domain renewal alert' });
    }
});

export default router;

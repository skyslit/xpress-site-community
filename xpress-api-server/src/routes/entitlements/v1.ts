import express from 'express';
import { z } from 'zod';
import { xpressSecurity } from '@skyslit/xpress-defense';
import { getDb } from '../../db';

const router = express.Router();

// Catalog is global (no siteId). `authorized` ACL requires a siteId for role checks.
const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
    { urlPath: '*', access: 'authenticated' },
]);

const entitlementDocSchema = z.object({
    key: z.string().trim().min(1),
    label: z.string().trim().min(1),
});

router.get('/', requireAuthenticatedUser, async (_req, res) => {
    try {
        const docs = await getDb().collection('entitlements')
            .find(
                { status: 'published' },
                { projection: { key: 1, label: 1 } },
            )
            .toArray();

        const entitlements = docs
            .map((doc) => entitlementDocSchema.safeParse(doc))
            .flatMap((result) => (result.success ? [result.data] : []))
            .sort((a, b) => a.label.localeCompare(b.label));

        return res.json({ entitlements });
    } catch (error) {
        console.error('List entitlements error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;

import { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getDb } from '../db';
import { getSiteFromHost } from '../repo';
import * as storeSettingsRepository from '../repositories/store-settings-repository';
import { logCaught } from '../lib/story-log';

async function getSiteIdFromRequest(req: Request): Promise<string | null> {
    let siteId: string | null = null;

    const host = req.headers['host']?.split(':')[0];
    if (host) {
        const site = await getSiteFromHost(host);
        if (site) {
            siteId = site._id.toString();
        }
    }

    if (!siteId && typeof req.query.siteId === 'string') {
        siteId = req.query.siteId;
    }

    return siteId || null;
}

const POLICY_TYPES = [
    { type: 'privacy', label: 'Privacy Policy', url: '/privacy-policy' },
    { type: 'terms', label: 'Terms & Conditions', url: '/terms-and-conditions' },
    { type: 'refund', label: 'Refund Policy', url: '/refund-policy' },
    { type: 'shipping', label: 'Shipping Policy', url: '/shipping-policy' }
] as const;

// GET - List enabled policy links for footer Support section
export async function getPolicyLinks(req: Request, res: Response) {
    try {
        const siteId = await getSiteIdFromRequest(req);
        if (!siteId) {
            return res.status(400).json({ error: 'siteId is required' });
        }

        if (!ObjectId.isValid(siteId)) {
            return res.status(400).json({ error: 'Invalid siteId format' });
        }

        const storeSettings = await storeSettingsRepository.findOne(String(siteId));

        const policyDocuments = (storeSettings as any)?.policyDocuments || {};

        const policies = POLICY_TYPES
            .filter(({ type }) => {
                const doc = policyDocuments?.[type];
                const isEnabled = doc?.isEnabled !== false; // default true
                const content = typeof doc?.content === 'string' ? doc.content.trim() : '';
                return isEnabled && content.length > 0;
            })
            .map(({ type, label, url }) => ({
                type,
                label,
                url
            }));

        return res.json({ policies });
    } catch (error) {
        logCaught('Policy links failed', error);
        return res.status(500).json({ error: 'Failed to fetch policies' });
    }
}


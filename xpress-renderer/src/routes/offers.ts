import { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getSiteFromHost } from '../repo';
import { getAssetUrl } from '../renderer-utils/get-asset-url';
import { logCaught, setLogSite } from '../lib/story-log';
import { getStoreCountry } from '../lib/store-currency';
import { loadComboOfferDetails } from '../utils/combo-offers';

/** Combo offers for one product, with the per-product fields the storefront modal needs. */
export async function getComboOffers(req: Request, res: Response) {
    try {
        const host = req.headers['host']?.split(':')[0];
        const site = host ? await getSiteFromHost(host) : null;
        if (!site) {
            return res.status(400).json({ error: 'Site not found' });
        }
        const siteId = site._id.toString();
        setLogSite(siteId);

        const productId = String(req.query.productId || '');
        if (!ObjectId.isValid(productId)) {
            return res.status(400).json({ error: 'productId is required' });
        }

        const { currencySymbol, taxLabel } = getStoreCountry(site);
        const offers = await loadComboOfferDetails(
            siteId,
            productId,
            getAssetUrl,
            currencySymbol,
            taxLabel,
        );
        return res.json({ offers });
    } catch (e) {
        logCaught('Combo offers lookup failed', e, { productId: req.query.productId });
        return res.status(500).json({ error: 'Failed to load offers' });
    }
}

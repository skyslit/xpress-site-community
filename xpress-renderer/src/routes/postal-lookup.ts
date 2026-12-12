import { Request, Response } from 'express';
import { logCaught } from '../lib/story-log';

/**
 * GET /store/postal-lookup?pincode=XXXXXX
 * Looks up an Indian PIN and returns district (as city) + state.
 */
export async function postalLookup(req: Request, res: Response) {
    try {
        const pincode = String(req.query.pincode ?? '').trim();

        if (!/^\d{6}$/.test(pincode)) {
            return res.status(400).json({ error: 'pincode must be a valid 6-digit number' });
        }

        const { default: postalcodes } = await import('postalcodes-india');
        const pinInfo = postalcodes.find(pincode);

        if (!pinInfo?.isValid || !pinInfo.state || !pinInfo.district) {
            return res.status(404).json({ error: 'pincode is not valid' });
        }

        return res.json({
            city: pinInfo.district,
            state: pinInfo.state,
        });
    } catch (error) {
        logCaught('Postal lookup failed', error);
        return res.status(500).json({ error: 'Failed to look up pincode' });
    }
}

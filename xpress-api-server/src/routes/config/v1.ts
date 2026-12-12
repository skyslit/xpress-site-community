import express from 'express';
import { getAppConfig } from '../../services/app-config';

const router = express.Router();

/** GET /api/config/v1/app-configs — public (same as web-app /api/app-configs) */
router.get('/app-configs', async (_req, res) => {
    try {
        const config = await getAppConfig();

        if (!config) {
            return res.status(404).json({ error: 'App configuration not found' });
        }

        return res.json({ success: true, data: config });
    } catch (error) {
        console.error('Get app configs error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;

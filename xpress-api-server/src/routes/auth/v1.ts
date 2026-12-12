import express from 'express';
import path from 'path';
import { z } from 'zod';
import ms from 'ms';
import { ObjectId } from 'mongodb';
import { xpressSecurity } from '@skyslit/xpress-defense';
import { getDb } from '../../db';
import { isStandaloneMode } from '../../lib/standalone-mode';
import { createLoginResponse } from '../../services/auth/login-response';

const router = express.Router();

/**
 * Standalone installs sign in with a password (./standalone.ts): they usually
 * cannot send email, and a second sign-in path would only widen the surface.
 */
const otpLoginGuard: express.RequestHandler = (_req, res, next) => {
    if (isStandaloneMode()) {
        return res.status(404).json({ error: 'One-time code sign-in is disabled on this server. Sign in with your password.' });
    }
    next();
};

const sendOTPSchema = z.object({
    email: z.string().email(),
    previousToken: z.string().optional(),
});

const verifyOTPSchema = z.object({
    email: z.string().email(),
    otp: z.string().min(6).max(6),
    token: z.string(),
    role: z.string().optional(),
    deviceType: z.enum(['web', 'app']).optional(),
    deviceName: z.string().trim().min(1).max(120).optional(),
});

const refreshTokenSchema = z.object({
    refreshToken: z.string(),
    onlyGenerateAccessToken: z.boolean().optional(),
});

router.post('/login/generate-otp-v2', otpLoginGuard, async (req, res) => {
    try {
        const body = req.body;

        const validationResult = sendOTPSchema.safeParse(body);

        if (!validationResult.success) {
            return res.status(400).json({
                error: (validationResult?.error as any)?.errors?.[0]?.message || validationResult?.error?.issues?.[0]?.message,
            });
        }

        let { email } = validationResult.data;

        const normalizedEmail = xpressSecurity.utils.normalizeEmail(email);
        email = normalizedEmail.email;

        const result = await xpressSecurity.identity.initiateIdentityVerification(email, '15m', body?.previousToken || undefined);
        let expiry = 'few minutes';

        try {
            // @ts-ignore
            expiry = ms(ms(result.expiryIn), { long: true });
        } catch (e) {
            console.error(e);
        }

        let emailSent = false;

        if (normalizedEmail.privilegeRequested === false && xpressSecurity.identity.TEST_USER_IDS.includes(email) === false && normalizedEmail.doNotSendOTP === false) {
            const emailResult = await xpressSecurity.communication.sendEmail({
                to: [email],
                subject: `Your OTP for Xpress Site - ${result.otp}`,
                body: {
                    html: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'otp-template.html'), { otp: result.otp, expiry }),
                    text: await xpressSecurity.communication.renderTemplateFile(path.join(process.cwd(), 'templates', 'email-templates', 'otp-template.txt'), { otp: result.otp, expiry }),
                },
            });

            if (emailResult.success === false) {
                return res.status(400).json({ error: emailResult.blockedToAddresses.map(address => address.reason).join(', ') });
            }

            emailSent = true;
        } else {
            emailSent = true;
        }

        return res.json({
            message: 'OTP generated successfully',
            email,
            emailSent,
            hashedOTP: result.token,
        });
    } catch (error) {
        console.error('Generate OTP error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/login/verify-otp-v2', otpLoginGuard, async (req, res) => {
    try {
        const body = req.body;

        const validationResult = verifyOTPSchema.safeParse(body);

        if (!validationResult.success) {
            return res.status(400).json({
                error: (validationResult.error as any).errors?.[0]?.message || validationResult.error.issues?.[0]?.message,
            });
        }

        let { email, otp, token, deviceType = 'app', deviceName = 'Not available' } = validationResult.data;

        const normalizedEmail = xpressSecurity.utils.normalizeEmail(email);
        email = normalizedEmail.email;

        const result = await xpressSecurity.identity.verifyIdentity(normalizedEmail, otp, token);

        if (result.success === false) {
            return res.status(400).json({ error: result.message });
        }

        return res.status(200).json(await createLoginResponse(email, deviceType, deviceName));
    } catch (error) {
        console.error('Verify OTP error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/login/refresh-token-v2', async (req, res) => {
    try {
        const body = req.body;
        const validationResult = refreshTokenSchema.safeParse(body);

        if (!validationResult.success) {
            return res.status(401).json({
                error: (validationResult?.error as any)?.errors?.[0]?.message || validationResult?.error?.issues?.[0]?.message,
            });
        }

        const { refreshToken } = validationResult.data;

        try {
            const creds = await xpressSecurity.userSession.reissueTokens(
                refreshToken,
                typeof body.onlyGenerateAccessToken === 'boolean' ? body.onlyGenerateAccessToken : false,
            );

            return res.status(200).json(creds);
        } catch (e: any) {
            console.error('Error refreshing token:', e);
            return res.status(401).json({ error: e.message });
        }
    } catch (error) {
        console.error('Error refreshing token:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
    { urlPath: '*', access: 'authenticated' },
]);

router.get('/sites', requireAuthenticatedUser, async (req, res) => {
    try {
        const siteAccesses: Array<{ siteId: string; roles?: string[] }> =
            (req as any).__xpressAccessResult?.tokenPayload?.siteAccesses || [];

        const rolesBySiteId = new Map<string, string[]>();
        const objectIds: ObjectId[] = [];
        for (const { siteId, roles = [] } of siteAccesses) {
            if (!ObjectId.isValid(siteId) || siteId.length !== 24) continue;
            objectIds.push(ObjectId.createFromHexString(siteId));
            rolesBySiteId.set(siteId, roles);
        }

        const sites = objectIds.length === 0
            ? []
            : await getDb().collection('sites').find(
                { _id: { $in: objectIds }, isDeleted: { $ne: true } },
                {
                    projection: {
                        title: 1,
                        companyName: 1,
                        slug: 1,
                        siteLaunched: 1,
                        ecommerceEnabled: 1,
                        'temporarilyClosed.enabled': 1,
                        'site.meta.domains': 1,
                        'meta.currencySymbol': 1,
                        'meta.countryCode': 1,
                        'meta.country': 1,
                    },
                },
            ).sort({ createdAt: -1 }).toArray();

        return res.json({
            sites: sites.map((site: any) => {
                const siteId = String(site._id);
                return {
                    siteId,
                    name: site.companyName || site.title || 'Unnamed site',
                    slug: typeof site.slug === 'string' ? site.slug : null,
                    roles: rolesBySiteId.get(siteId) ?? [],
                    domains: Array.isArray(site.site?.meta?.domains) ? site.site.meta.domains : [],
                    siteLaunched: !!site.siteLaunched,
                    ecommerceEnabled: site.ecommerceEnabled === true,
                    temporarilyClosed: site.temporarilyClosed?.enabled === true,
                    currencySymbol: site.meta?.currencySymbol || '₹',
                    countryCode: site.meta?.countryCode || 'IN',
                    country: site.meta?.country || 'India',
                };
            }),
        });
    } catch (error) {
        console.error('List sites error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/whoami', requireAuthenticatedUser, async (req, res) => {
    try {
        const payload = (req as any).__xpressAccessResult?.tokenPayload;
        if (!payload?.email || !payload?.userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        return res.json({
            email: payload.email,
            userId: payload.userId,
            firstName: payload.firstName || null,
            lastName: payload.lastName || null,
            roles: payload.roles || [],
        });
    } catch (error) {
        console.error('Whoami error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/logout', async (req, res) => {
    console.log('Logout request received');
    try {
        let token = req.headers.authorization;
        token = String(token).replace('Bearer ', '');
        if (token && token !== 'undefined' && token !== 'null') {
            const sessionRevoked = await xpressSecurity.userSession.revokeSessionByToken(token);
            console.log('Session revoked:', sessionRevoked);
        }

        const userId = req.headers['x-user-id'];
        if (!userId) {
            console.log('Unauthorized');
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const { deviceToken } = req.body || {};

        res.cookie('auth-token', '', {
            httpOnly: true,
            secure: true,
            sameSite: 'strict',
            maxAge: 0,
        });

        const db = getDb();
        const collection = db.collection('device_tokens');
        if (deviceToken) {
            await collection.deleteOne({ token: deviceToken });
        }

        return res.status(200).json({ message: 'Logout successful' });
    } catch (error) {
        console.error('Logout error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;

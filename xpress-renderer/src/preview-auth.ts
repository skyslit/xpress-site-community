import { CookieOptions, NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { xpressSecurity, xpressUtils } from '@skyslit/xpress-defense';
import { getRequestSource } from './utils/get-request-source';
import { getSiteFromHost } from './repo';
import { logCaught, logInfo } from './lib/story-log';

const PREVIEW_GATE_USER_ID = 'preview.gate@xpress.site';
const AUTH_COOKIE_NAME = 'preview_authorization';
const CHALLENGE_COOKIE_NAME = 'preview_otp_challenge';
const AUTH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const CHALLENGE_MAX_AGE_MS = 10 * 60 * 1000;
const PREVIEW_OTP_NOTIFICATION_TTL_SECONDS = 15 * 60;

const verifySchema = z.object({
    otp: z.string().regex(/^\d{6}$/),
});

function getPreviewBaseDomain(): string | undefined {
    const previewBaseDomain = (process.env.PREVIEW_BASE_DOMAIN || '').trim();
    return previewBaseDomain || undefined;
}

function isPreviewHost(host: string): boolean {
    const previewBaseDomain = getPreviewBaseDomain();
    if (!previewBaseDomain) {
        return false;
    }

    return host.endsWith(`.${previewBaseDomain}`);
}

function getPreviewCookieBaseOptions(): CookieOptions {
    return {
        httpOnly: true,
        sameSite: 'none',
        // SameSite=None requires Secure; preview URLs are always https://
        secure: true,
        // CHIPS: allow the cookie inside the cross-site editor iframe
        partitioned: true,
        path: '/',
    };
}

function getCookieValue(req: Request, name: string): string | undefined {
    const value = req.cookies?.[name];
    if (typeof value !== 'string' || !value.trim()) {
        return undefined;
    }

    return value;
}

function firstQueryValue(value: unknown): string | undefined {
    if (typeof value === 'string' && value.trim()) {
        return value.trim();
    }

    if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim()) {
        return value[0].trim();
    }

    return undefined;
}

function getQueryOtpAndToken(req: Request): { otp: string; token: string } | null {
    const otp = firstQueryValue(req.query?.otp);
    const token = firstQueryValue(req.query?.token);
    if (!otp || !token) {
        return null;
    }

    return { otp, token };
}

function strippedPreviewPath(req: Request): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query || {})) {
        if (key === 'otp' || key === 'token') {
            continue;
        }

        const nextValue = firstQueryValue(value);
        if (nextValue) {
            params.set(key, nextValue);
        }
    }

    const search = params.toString();
    return search ? `${req.path}?${search}` : req.path;
}

async function grantPreviewAuthorization(res: Response, siteId: string): Promise<void> {
    const authorizationToken = await xpressSecurity.userSession.createMetadataToken(
        { purpose: 'preview_authorization', siteId },
        '7d',
    );

    res.clearCookie(CHALLENGE_COOKIE_NAME, getPreviewCookieBaseOptions());
    res.cookie(AUTH_COOKIE_NAME, authorizationToken, {
        ...getPreviewCookieBaseOptions(),
        maxAge: AUTH_MAX_AGE_MS,
    });
}

async function consumePreviewQueryAuth(req: Request, res: Response): Promise<boolean> {
    const credentials = getQueryOtpAndToken(req);
    if (!credentials) {
        return false;
    }

    const parsed = verifySchema.safeParse({ otp: credentials.otp });
    if (!parsed.success) {
        return false;
    }

    const siteId = await getPreviewSiteId(req);
    if (!siteId) {
        return false;
    }

    const normalizedEmail = xpressSecurity.utils.normalizeEmail(PREVIEW_GATE_USER_ID);
    const { success, verified } = await xpressSecurity.identity.verifyIdentity(
        normalizedEmail,
        parsed.data.otp,
        credentials.token,
    );

    if (!(success && verified)) {
        return false;
    }

    await grantPreviewAuthorization(res, siteId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.redirect(302, strippedPreviewPath(req));
    return true;
}

async function hasValidPreviewAuthorization(req: Request): Promise<boolean> {
    const siteId = await getPreviewSiteId(req);
    if (!siteId) {
        return false;
    }

    const token = getCookieValue(req, AUTH_COOKIE_NAME);
    if (!token) {
        return false;
    }

    const verified = await xpressSecurity.userSession.validateMetadataToken(token);
    return (
        verified?.metadata?.purpose === 'preview_authorization' &&
        String(verified?.metadata?.siteId) === siteId
    );
}

async function getPreviewSite(req: Request): Promise<any | null> {
    const { host } = getRequestSource(req);
    if (!isPreviewHost(host)) {
        return null;
    }

    try {
        return await getSiteFromHost(host);
    } catch (error) {
        logCaught('Preview site lookup failed', error);
        return null;
    }
}

async function getPreviewSiteId(req: Request): Promise<string | null> {
    const site = await getPreviewSite(req);
    return site?._id ? String(site._id) : null;
}

async function sendPreviewOtpNotification(otp: string, siteId: string): Promise<void> {
    try {
        await xpressUtils.sendNotification({
            siteId,
            title: 'Preview verification code',
            message: `Your preview code is ${otp}`,
            cardType: 'preview_otp',
            action: '',
            notificationKey: `preview-otp/${siteId}`,
            expiryAt: new Date(Date.now() + PREVIEW_OTP_NOTIFICATION_TTL_SECONDS * 1000),
            ttlInSeconds: PREVIEW_OTP_NOTIFICATION_TTL_SECONDS,
            priority: 'normal',
            sound: null,
            interruptionLevel: 'passive',
            payload: {
                otp,
            },
        });
    } catch (error) {
        logCaught('Preview code notification failed', error, undefined, { siteId });
    }
}

function renderOtpHtml(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Enter Preview Code</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600&family=IBM+Plex+Sans:wght@400;500&family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;700&display=swap" rel="stylesheet">
    <style>
        :root { color-scheme: light; }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            min-height: 100vh;
            font-family: Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif;
            background: #F5F5F5;
            color: #111111;
            display: flex;
            flex-direction: column;
        }
        .topbar {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            padding: 20px 20px 12px;
            flex-shrink: 0;
        }
        .brand {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
        }
        .brand-header {
            display: none;
        }
        .brand-page {
            justify-content: center;
            margin-bottom: 28px;
        }
        .brand img {
            height: 22px;
            width: auto;
            display: block;
        }
        .brand-name {
            font-family: "Plus Jakarta Sans", Inter, sans-serif;
            font-size: 15px;
            font-weight: 700;
            color: #111;
            letter-spacing: -0.02em;
            white-space: nowrap;
        }
        .brand-divider {
            width: 1px;
            height: 16px;
            background: #D0D0D0;
            flex-shrink: 0;
        }
        .brand-label {
            font-family: "Plus Jakarta Sans", Inter, sans-serif;
            font-size: 14px;
            font-weight: 500;
            color: #111;
            white-space: nowrap;
        }
        .download-wrap {
            position: relative;
            flex-shrink: 0;
        }
        .download-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            border: 1px solid #DEDEDE;
            background: #fff;
            color: #111;
            border-radius: 999px;
            padding: 8px 14px;
            font-family: Inter, sans-serif;
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
        }
        .download-btn svg {
            width: 14px;
            height: 14px;
            transition: transform 0.2s ease;
        }
        .download-wrap.open .download-btn svg {
            transform: rotate(180deg);
        }
        .download-menu {
            display: none;
            position: absolute;
            right: 0;
            top: calc(100% + 8px);
            width: 190px;
            background: #fff;
            border: 1px solid #E5E5E5;
            border-radius: 10px;
            box-shadow: 0 8px 24px rgba(0,0,0,0.08);
            overflow: hidden;
            z-index: 20;
        }
        .download-wrap.open .download-menu {
            display: block;
        }
        .download-menu a {
            display: block;
            padding: 10px 14px;
            color: #374151;
            text-decoration: none;
            font-size: 13px;
            font-weight: 500;
        }
        .download-menu a:hover {
            background: #F5F5F5;
        }
        .page {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: flex-start;
            padding: 20px 20px 32px;
        }
        .page-inner {
            width: 100%;
            max-width: 420px;
            display: flex;
            flex-direction: column;
            align-items: center;
        }
        .card {
            width: 100%;
            max-width: 420px;
            min-height: 580px;
            background: #fff;
            border-radius: 24px;
            border: 1px solid #DEDEDE;
            box-shadow: 0 3px 15px #00000029;
            overflow: hidden;
            padding: 44px 28px 0;
            text-align: center;
            display: flex;
            flex-direction: column;
        }
        .card form {
            flex: 0 0 auto;
        }
        .cartoon {
            margin-top: auto;
            padding: 36px 16px 48px;
        }
        h1 {
            margin: 0 0 12px;
            font-family: "Bricolage Grotesque", Inter, sans-serif;
            font-size: 22px;
            font-weight: 600;
            letter-spacing: -0.03em;
            color: #111;
        }
        .desc {
            margin: 0 auto 28px;
            max-width: 340px;
            color: #5F5F5F;
            line-height: 1.55;
            font-size: 12px;
            font-weight: 400;
            font-family: "IBM Plex Sans", Inter, sans-serif;
        }
        .desc strong {
            color: #000;
            font-weight: 500;
            font-family: "IBM Plex Sans", Inter, sans-serif;
        }
        .otp {
            display: flex;
            gap: 8px;
            justify-content: center;
            margin: 0 auto 16px;
            max-width: 320px;
        }
        .otp input {
            width: 52px;
            height: 76px;
            border: 1.5px solid transparent;
            border-radius: 10px;
            background: #F5F5F5;
            text-align: center;
            font-size: 24px;
            font-weight: 700;
            font-family: Inter, sans-serif;
            color: #111;
            outline: none;
        }
        .otp input:focus {
            border-color: #5B8DEF;
            background: #fff;
            box-shadow: 0 0 0 3px rgba(91, 141, 239, 0.18);
        }
        #submit-btn {
            width: 100%;
            max-width: 320px;
            border: 0;
            border-radius: 12px;
            background: #111;
            color: #fff;
            font-family: Inter, sans-serif;
            font-size: 13px;
            font-weight: 600;
            padding: 14px;
            cursor: pointer;
        }
        #submit-btn:disabled {
            opacity: 0.55;
            cursor: default;
        }
        .status {
            min-height: 18px;
            margin: 12px auto 0;
            max-width: 320px;
            font-size: 12px;
            color: #6B6B6B;
        }
        .status.error { color: #b91c1c; }
        .cartoon img {
            display: block;
            width: 85%;
            max-width: 320px;
            height: auto;
            margin: 0 auto;
            user-select: none;
            pointer-events: none;
            object-fit: contain;
        }
        @media (max-width: 640px) {
            .topbar {
                justify-content: space-between;
                padding: 16px 16px 10px;
            }
            .brand-header {
                display: flex;
                justify-content: flex-start;
                margin-bottom: 0;
            }
            .brand-page {
                display: none;
            }
            .brand img { height: 20px; }
            .brand-name { font-size: 14px; }
            .brand-label { font-size: 13px; }
            .card { min-height: 520px; padding: 36px 20px 0; border-radius: 20px; }
            h1 { font-size: 20px; }
            .otp input { width: 46px; height: 68px; font-size: 22px; }
        }
        @media (max-width: 480px) {
            .topbar { padding: 14px 16px 8px; }
        }
    </style>
</head>
<body>
    <header class="topbar">
        <div class="brand brand-header">
            <img src="https://cdn.xpress.site/__public/Group%204%402x.png" alt="" width="22" height="22">
            <span class="brand-name">Xpress.Site</span>
            <span class="brand-divider" aria-hidden="true"></span>
            <span class="brand-label">Preview</span>
        </div>
        <div class="download-wrap" id="download-wrap">
            <button type="button" class="download-btn" id="download-btn" aria-expanded="false">
                Get the app
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
            </button>
            <div class="download-menu" id="download-menu">
                <a href="https://apps.apple.com/in/app/xpress-site/id6753136392" target="_blank" rel="noopener noreferrer">Download for iPhone</a>
                <a href="https://play.google.com/store/apps/details?id=site.xpress.app&pcampaignid=web_share" target="_blank" rel="noopener noreferrer">Download for Android</a>
            </div>
        </div>
    </header>

    <div class="page">
        <div class="page-inner">
            <div class="brand brand-page">
                <img src="https://cdn.xpress.site/__public/Group%204%402x.png" alt="" width="22" height="22">
                <span class="brand-name">Xpress.Site</span>
                <span class="brand-divider" aria-hidden="true"></span>
                <span class="brand-label">Preview</span>
            </div>
            <main class="card">
                <h1>Enter Preview Code</h1>
                <p class="desc">
                    Enter the 6-digit code shown on your
                    <strong>Xpress Site mobile app &gt; Notifications tab</strong>
                    to preview changes on that device
                </p>
                <form id="otp-form">
                    <div class="otp" id="otp-inputs">
                        <input inputmode="numeric" maxlength="1" autocomplete="one-time-code" aria-label="Digit 1">
                        <input inputmode="numeric" maxlength="1" aria-label="Digit 2">
                        <input inputmode="numeric" maxlength="1" aria-label="Digit 3">
                        <input inputmode="numeric" maxlength="1" aria-label="Digit 4">
                        <input inputmode="numeric" maxlength="1" aria-label="Digit 5">
                        <input inputmode="numeric" maxlength="1" aria-label="Digit 6">
                    </div>
                    <button type="submit" id="submit-btn">Confirm</button>
                    <div class="status" id="status"></div>
                </form>
                <div class="cartoon">
                    <img src="/public/images/live-cartoon.png" alt="" width="1047" height="271">
                </div>
            </main>
        </div>
    </div>

    <script>
        const inputs = Array.from(document.querySelectorAll('#otp-inputs input'));
        const form = document.getElementById('otp-form');
        const statusEl = document.getElementById('status');
        const submitBtn = document.getElementById('submit-btn');
        const downloadWrap = document.getElementById('download-wrap');
        const downloadBtn = document.getElementById('download-btn');

        downloadBtn.addEventListener('click', () => {
            const open = downloadWrap.classList.toggle('open');
            downloadBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        document.addEventListener('mousedown', (event) => {
            if (!downloadWrap.contains(event.target)) {
                downloadWrap.classList.remove('open');
                downloadBtn.setAttribute('aria-expanded', 'false');
            }
        });

        function setStatus(message, isError) {
            statusEl.textContent = message;
            statusEl.classList.toggle('error', Boolean(isError));
        }

        function getOtp() {
            return inputs.map((input) => input.value).join('');
        }

        inputs.forEach((input, index) => {
            input.addEventListener('input', (event) => {
                const value = event.target.value.replace(/\\D/g, '').slice(-1);
                event.target.value = value;
                if (value && inputs[index + 1]) {
                    inputs[index + 1].focus();
                }
                if (getOtp().length === 6) {
                    form.requestSubmit();
                }
            });
            input.addEventListener('keydown', (event) => {
                if (event.key === 'Backspace' && !event.target.value && inputs[index - 1]) {
                    inputs[index - 1].focus();
                }
            });
            input.addEventListener('paste', (event) => {
                event.preventDefault();
                const pasted = (event.clipboardData || window.clipboardData).getData('text').replace(/\\D/g, '').slice(0, 6);
                pasted.split('').forEach((digit, digitIndex) => {
                    if (inputs[digitIndex]) {
                        inputs[digitIndex].value = digit;
                    }
                });
                const nextIndex = Math.min(pasted.length, inputs.length - 1);
                inputs[nextIndex].focus();
                if (pasted.length === 6) {
                    form.requestSubmit();
                }
            });
        });

        async function initiate() {
            try {
                const response = await fetch('/__preview-auth/initiate', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({})
                });
                if (!response.ok) {
                    throw new Error('Could not send the preview code');
                }
                setStatus('');
            } catch (error) {
                setStatus(error.message || 'Could not send the preview code', true);
            }
        }

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const otp = getOtp();
            if (otp.length !== 6) {
                setStatus('Enter all 6 digits', true);
                return;
            }

            submitBtn.disabled = true;
            setStatus('Verifying…');
            try {
                const response = await fetch('/__preview-auth/verify', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ otp })
                });
                const payload = await response.json().catch(() => ({}));
                if (!response.ok || !payload.ok) {
                    throw new Error(payload.message || 'The code you entered is incorrect');
                }
                window.location.reload();
            } catch (error) {
                setStatus(error.message || 'The code you entered is incorrect', true);
                submitBtn.disabled = false;
            }
        });

        initiate();
        inputs[0].focus();
    </script>
</body>
</html>`;
}

export const previewAuthRouter = Router();

previewAuthRouter.post('/__preview-auth/initiate', async (req: Request, res: Response) => {
    try {
        const siteId = await getPreviewSiteId(req);
        if (!siteId) {
            res.status(400).json({ ok: false, message: 'Preview site not found' });
            return;
        }

        const previousToken = getCookieValue(req, CHALLENGE_COOKIE_NAME);
        const { otp, token } = await xpressSecurity.identity.initiateIdentityVerification(
            PREVIEW_GATE_USER_ID,
            '10m',
            previousToken,
        );

        res.cookie(CHALLENGE_COOKIE_NAME, token, {
            ...getPreviewCookieBaseOptions(),
            maxAge: CHALLENGE_MAX_AGE_MS,
        });

        logInfo('Sending preview code', undefined, { siteId });
        await sendPreviewOtpNotification(otp, siteId);
        logInfo('Preview code sent', undefined, { siteId });
        res.json({ ok: true });
    } catch (error) {
        logCaught('Preview code send failed', error);
        res.status(500).json({ ok: false, message: 'Could not send the preview code' });
    }
});

previewAuthRouter.post('/__preview-auth/verify', async (req: Request, res: Response) => {
    try {
        const parsed = verifySchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ ok: false, message: 'Enter a valid 6-digit code' });
            return;
        }

        const challengeToken = getCookieValue(req, CHALLENGE_COOKIE_NAME);
        if (!challengeToken) {
            res.status(400).json({ ok: false, message: 'Preview code expired. Refresh the page and try again.' });
            return;
        }

        const normalizedEmail = xpressSecurity.utils.normalizeEmail(PREVIEW_GATE_USER_ID);
        const { success, verified, message } = await xpressSecurity.identity.verifyIdentity(
            normalizedEmail,
            parsed.data.otp,
            challengeToken,
        );

        if (!(success && verified)) {
            logInfo('Preview code rejected');
            res.status(401).json({ ok: false, message: message || 'The code you entered is incorrect' });
            return;
        }

        const siteId = await getPreviewSiteId(req);
        if (!siteId) {
            res.status(400).json({ ok: false, message: 'Preview site not found' });
            return;
        }

        logInfo('Preview code verified', undefined, { siteId });
        await grantPreviewAuthorization(res, siteId);
        res.json({ ok: true });
    } catch (error) {
        logCaught('Preview code verify failed', error);
        res.status(500).json({ ok: false, message: 'Could not verify the preview code' });
    }
});

export async function previewAuthMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const { host } = getRequestSource(req);
        if (!isPreviewHost(host)) {
            next();
            return;
        }

        if (req.path.startsWith('/__preview-auth/')) {
            next();
            return;
        }

        const previewSite = await getPreviewSite(req);
        if (previewSite?.previewType === 'cli-preview') {
            next();
            return;
        }

        if (req.method === 'GET' || req.method === 'HEAD') {
            if (await consumePreviewQueryAuth(req, res)) {
                return;
            }

            if (await hasValidPreviewAuthorization(req)) {
                if (firstQueryValue(req.query?.otp) || firstQueryValue(req.query?.token)) {
                    res.setHeader('Cache-Control', 'private, no-store');
                    res.redirect(302, strippedPreviewPath(req));
                    return;
                }

                next();
                return;
            }

            res.setHeader('Cache-Control', 'private, no-store');
            res.status(200).type('html').send(renderOtpHtml());
            return;
        }

        if (await hasValidPreviewAuthorization(req)) {
            next();
            return;
        }

        res.status(401).json({ error: 'Preview authorization required' });
    } catch (error) {
        logCaught('Preview auth failed', error);
        next(error);
    }
}

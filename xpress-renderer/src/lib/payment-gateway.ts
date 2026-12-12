import { createHmac } from 'crypto';
import { getDb } from '../db';
import { toInternalPluginUrl } from './plugin-internal-url';

const CATALOG_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export type CatalogGateway = {
    id: string;
    baseUrl: string;
    hashSecret: string;
};

export type GatewayPaymentStart = {
    orderId: string;
    amount: number;
    currency: string;
    customer: { name: string; email: string; phone: string };
    storeName: string;
    themeColor: string;
    successUrl: string;
    cancelUrl: string;
};

export type GatewayReconcileResult = {
    state: 'paid' | 'pending' | 'failed';
    paymentId?: string;
    amount?: number;
    currency?: string;
    method?: string;
    paidAt?: string;
    captured?: boolean;
    paymentStatus?: string;
};

export async function findCatalogGateway(id: string | null | undefined): Promise<CatalogGateway | null> {
    if (!id || id === 'cod' || id === 'upi' || !CATALOG_ID.test(id)) return null;
    const doc = await getDb().collection('payment_methods').findOne({ id });
    const baseUrl = typeof doc?.baseUrl === 'string' ? doc.baseUrl.trim() : '';
    const hashSecret = typeof doc?.hashSecret === 'string' ? doc.hashSecret.trim() : '';
    if (!baseUrl || !hashSecret) return null;
    return { id, baseUrl, hashSecret };
}

function signedPluginUrl(
    gateway: CatalogGateway,
    siteId: string,
    action: string,
    pathname: string,
    extra?: Record<string, string>,
): string {
    const ts = Math.floor(Date.now() / 1000);
    const verify = createHmac('sha256', gateway.hashSecret).update(`${action}.${siteId}.${ts}`).digest('hex');
    const url = new URL(pathname, gateway.baseUrl.endsWith('/') ? gateway.baseUrl : `${gateway.baseUrl}/`);
    url.searchParams.set('siteId', siteId);
    url.searchParams.set('ts', String(ts));
    url.searchParams.set('verify', verify);
    if (extra) {
        for (const [key, value] of Object.entries(extra)) url.searchParams.set(key, value);
    }
    return url.toString();
}

function isHttpUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
        return false;
    }
}

function gatewayBaseUrl(gateway: CatalogGateway): URL {
    return new URL(gateway.baseUrl.endsWith('/') ? gateway.baseUrl : `${gateway.baseUrl}/`);
}

function isUnderGatewayBase(gateway: CatalogGateway, candidate: URL): boolean {
    const base = gatewayBaseUrl(gateway);
    if (candidate.origin !== base.origin) return false;
    const basePath = base.pathname.replace(/\/$/, '') || '';
    const path = candidate.pathname.replace(/\/$/, '') || '';
    if (!basePath) return true;
    return path === basePath || path.startsWith(`${basePath}/`);
}

/** Map a plugin-hosted URL onto the store-domain proxy path when it is under the gateway baseUrl. */
export function rewritePluginUrlToSiteProxy(
    gateway: CatalogGateway,
    pluginUrl: string,
    storeOrigin: string,
): string {
    try {
        const upstream = new URL(pluginUrl);
        if (!isUnderGatewayBase(gateway, upstream)) return pluginUrl;
        const base = gatewayBaseUrl(gateway);
        const basePath = base.pathname.replace(/\/$/, '') || '';
        const relative = (basePath ? upstream.pathname.slice(basePath.length) : upstream.pathname)
            .replace(/^\/+/, '');
        const origin = storeOrigin.replace(/\/$/, '');
        const pathSuffix = relative ? `/${relative}` : '';
        return `${origin}/plugins/${gateway.id}${pathSuffix}${upstream.search}`;
    } catch {
        return pluginUrl;
    }
}

export function isUpstreamUnderGatewayBase(gateway: CatalogGateway, upstreamUrl: string): boolean {
    try {
        return isUnderGatewayBase(gateway, new URL(upstreamUrl));
    } catch {
        return false;
    }
}

export async function startGatewayPayment(
    gateway: CatalogGateway,
    siteId: string,
    input: GatewayPaymentStart,
): Promise<{ reference: string; url: string }> {
    const response = await fetch(toInternalPluginUrl(signedPluginUrl(gateway, siteId, 'payments/start', 'payments/start')), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
    });
    const body = await response.json().catch(() => null) as { reference?: unknown; url?: unknown; error?: unknown } | null;
    if (!response.ok || typeof body?.reference !== 'string' || typeof body?.url !== 'string' || !isHttpUrl(body.url)) {
        const message = typeof body?.error === 'string' ? body.error : 'Failed to start payment';
        throw new Error(message);
    }
    return { reference: body.reference, url: body.url };
}

export async function reconcileGatewayPayment(
    gateway: CatalogGateway,
    siteId: string,
    reference: string,
    source: 'callback' | 'poll',
): Promise<GatewayReconcileResult> {
    const response = await fetch(toInternalPluginUrl(signedPluginUrl(gateway, siteId, 'payments/reconcile', 'payments/reconcile', {
        reference,
        source,
    })));
    const body = await response.json().catch(() => null) as GatewayReconcileResult | null;
    if (!response.ok || !body || (body.state !== 'paid' && body.state !== 'pending' && body.state !== 'failed')) {
        throw new Error('Failed to reconcile payment');
    }
    return body;
}

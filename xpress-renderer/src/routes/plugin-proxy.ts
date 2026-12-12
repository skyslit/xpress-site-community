import { Request, Response } from 'express';
import { getRequestSource } from '../utils/get-request-source';
import { getSiteFromHost } from '../repo';
import {
    findCatalogGateway,
    isUpstreamUnderGatewayBase,
    rewritePluginUrlToSiteProxy,
    type CatalogGateway,
} from '../lib/payment-gateway';
import { logCaught } from '../lib/story-log';
import { toInternalPluginUrl } from '../lib/plugin-internal-url';

const FORWARD_REQUEST_HEADERS = ['accept', 'accept-language', 'content-type'] as const;

function requestOrigin(req: Request): string {
    const forwarded = req.get('x-forwarded-proto');
    const proto = (forwarded ? forwarded.split(',')[0] : req.protocol || 'http').trim();
    const host = req.get('host') || 'localhost';
    return `${proto}://${host}`;
}

function normalizeProxyPath(raw: unknown): string | null {
    let value = '';
    if (Array.isArray(raw)) {
        value = raw.map(String).join('/');
    } else if (typeof raw === 'string') {
        value = raw;
    } else if (raw != null) {
        value = String(raw);
    }
    value = value.replace(/^\/+/, '');
    if (value.split('/').some((segment) => segment === '..')) return null;
    return value;
}

function buildUpstreamUrl(gateway: CatalogGateway, proxyPath: string, req: Request): URL | null {
    const base = gateway.baseUrl.endsWith('/') ? gateway.baseUrl : `${gateway.baseUrl}/`;
    let upstream: URL;
    try {
        upstream = new URL(proxyPath || '.', base);
    } catch {
        return null;
    }
    const queryIndex = req.originalUrl.indexOf('?');
    if (queryIndex >= 0) {
        upstream.search = req.originalUrl.slice(queryIndex + 1);
    } else {
        upstream.search = '';
    }
    if (!isUpstreamUnderGatewayBase(gateway, upstream.toString())) return null;
    return upstream;
}

function forwardRequestHeaders(req: Request): Headers {
    const headers = new Headers();
    for (const name of FORWARD_REQUEST_HEADERS) {
        const value = req.get(name);
        if (value) headers.set(name, value);
    }
    return headers;
}

function serializeBody(req: Request): { body?: BodyInit; headers: Headers } {
    const headers = forwardRequestHeaders(req);
    if (req.method === 'GET' || req.method === 'HEAD') {
        return { headers };
    }
    if (req.body == null || req.body === '') {
        return { headers };
    }
    if (Buffer.isBuffer(req.body)) {
        return { body: new Uint8Array(req.body), headers };
    }
    if (typeof req.body === 'string') {
        return { body: req.body, headers };
    }
    if (typeof req.body === 'object') {
        if (!headers.has('content-type')) {
            headers.set('content-type', 'application/json');
        }
        return { body: JSON.stringify(req.body), headers };
    }
    return { headers };
}

async function proxyToGateway(req: Request, res: Response, gateway: CatalogGateway, proxyPath: string) {
    const upstream = buildUpstreamUrl(gateway, proxyPath, req);
    if (!upstream) {
        return res.status(400).send('Bad request');
    }

    const storeOrigin = requestOrigin(req);
    const { body, headers } = serializeBody(req);

    let response: globalThis.Response;
    try {
        // upstream stays the public URL: redirects are resolved and matched against it.
        response = await fetch(toInternalPluginUrl(upstream.toString()), {
            method: req.method,
            headers,
            body,
            redirect: 'manual',
        });
    } catch (error) {
        logCaught('Plugin proxy upstream failed', error, { pluginId: gateway.id, upstream: upstream.toString() });
        return res.status(502).send('Bad gateway');
    }

    const location = response.headers.get('location');
    if (location) {
        try {
            const absolute = new URL(location, upstream).toString();
            res.setHeader('Location', rewritePluginUrlToSiteProxy(gateway, absolute, storeOrigin));
        } catch {
            res.setHeader('Location', location);
        }
    }

    const contentType = response.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);

    const buffer = Buffer.from(await response.arrayBuffer());
    return res.status(response.status).send(buffer);
}

export async function pluginProxyHandler(req: Request, res: Response) {
    try {
        const { host } = getRequestSource(req);
        const site = await getSiteFromHost(host);
        if (!site) {
            return res.status(404).send('Not found');
        }

        const pluginId = typeof req.params.pluginId === 'string' ? req.params.pluginId : '';
        const gateway = await findCatalogGateway(pluginId);
        if (!gateway) {
            return res.status(404).send('Not found');
        }

        const proxyPath = normalizeProxyPath(req.params.proxyPath);
        if (proxyPath === null) {
            return res.status(400).send('Bad request');
        }

        return await proxyToGateway(req, res, gateway, proxyPath);
    } catch (error) {
        logCaught('Plugin proxy failed', error, { path: req.path });
        return res.status(500).send('Internal server error');
    }
}

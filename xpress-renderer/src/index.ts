require('dotenv').config();

import express from 'express';
import morgan from 'morgan';
import path from 'path';
import cookieParser from 'cookie-parser';
import { getStyle, Renderer } from './renderer';
import { MongoClient } from 'mongodb';
import { getDb, setDb } from './db';
import http from 'http';
import { getSiteFromHost } from './repo';
import { getFile } from './storage';
import { CDN_ROUTE_PREFIX, cdnHandler } from './routes/cdn';
import { searchProducts } from './routes/search';
import { postalLookup } from './routes/postal-lookup';
import { buyNow } from './routes/cart';
import { getProductsListing, getRelatedProducts } from './routes/products';
import { getComboOffers } from './routes/offers';
import { getCategoriesListing } from './routes/categories';
import { getCollectionsListing } from './routes/collections';
import { getPolicyLinks } from './routes/policies';
import { createOrder, getOrder, trackOrder, cancelOrder, getOrderDigitalDownloads } from './routes/orders';
import { processGatewayPaymentHandler } from './routes/payment';
import { pluginProxyHandler } from './routes/plugin-proxy';
import { sitemapHandler } from './routes/sitemap';
import { robotsHandler } from './routes/robots';
import { llmsHandler } from './routes/llms';
import fs from 'fs';
import compression from 'compression';
import promClient from 'prom-client';
import { getRequestSource } from './utils/get-request-source';
import reviewRoutes from './routes/reviews';
import { addItemToCartV2, applyCouponV2, applyOfferV2, clearCartV2, createCartV2, getCartV2, removeCartItemV2, removeCouponV2, saveCheckoutContextV2, updateCartItemV2 } from './core/cart-v2/handlers';
import { previewAuthMiddleware, previewAuthRouter } from './preview-auth';
import {
  storeClosedGuardMiddleware,
  storeClosedUnlockRouter,
} from './store-closed-guard';
import { getStoreClosedPrivateMode } from './request-context';
import { setCookieGatedNoStore } from './utils/cookie-gated-cache';
import cors from 'cors';
import { xpressLogs } from '@skyslit/xpress-defense';
import { logCaught } from './lib/story-log';
import { standaloneAdminUrl } from './utils/standalone-mode';

xpressLogs.start();

function isAllowedStoreOrigin(origin: string | undefined): boolean {
    if (!origin || !URL.canParse(origin)) return false;
    const { hostname } = new URL(origin);
    if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
    const baseDomain = process.env.BASE_DOMAIN;
    return Boolean(baseDomain && (hostname === baseDomain || hostname.endsWith(`.${baseDomain}`)));
}

promClient.collectDefaultMetrics();

// Create custom metrics
const httpRequestCounter = new promClient.Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
});

const httpRequestDuration = new promClient.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});

const app = express();
const port = 3001;

app.use(xpressLogs.requestMiddleware);

app.use((req, res, next) => {
    const end = httpRequestDuration.startTimer();

    res.on('finish', () => {
        const route = req.route?.path || 'unknown';
        httpRequestCounter.inc({
            method: req.method,
            route,
            status_code: res.statusCode,
        });
        end({
            method: req.method,
            route,
            status_code: res.statusCode,
        });
    });

    next();
});

let serverMaintenanceHtml = '';
app.use(async (req, res, next) => {
    if (process.env.SHORT_MAINTENANCE === 'true') {
        if (!serverMaintenanceHtml) {
            serverMaintenanceHtml = fs.readFileSync(path.join(process.cwd(), 'static', 'server-maintenance.html'), 'utf-8');
        }
    
        res.setHeader('content-type', 'text/html');
        res.send(serverMaintenanceHtml);
    } else {
        next();
    }
})

app.use(compression({
    filter: (req, res) => {
        const type = res.getHeader('Content-Type') || '';
        return /json|text|javascript|css|html/.test(type as string);
    }
}));

app.use((req, res, next) => {
    res.setHeader('X-Powered-By', 'Xpress Server');
    next();
});

app.use(morgan('dev'));

const metricsApp = express();
metricsApp.get('/metrics', async (req, res) => {
    res.set('Content-Type', promClient.register.contentType);
    res.end(await promClient.register.metrics());
});
const metricsServer = http.createServer(metricsApp);
metricsServer.on('error', (err) => {
    console.error('Metrics server error', err);
});
const METRICS_PORT = Number(process.env.METRICS_PORT) || 9090;
metricsServer.listen(METRICS_PORT, () => {
    console.log(`Metrics server is running on port ${METRICS_PORT}`);
});

// Local media storage (no BUCKET_S3_ENDPOINT): public objects at /cdn/<key>.
app.use(CDN_ROUTE_PREFIX, cdnHandler);

app.use('/public/templates/:templateId/static', (req, res, next) => {
    const templatePath = path.join(process.cwd(), 'templates', req.params.templateId, 'static');
    if (!fs.existsSync(templatePath)) {
        return res.status(404).json({ error: 'File not found' });
    }

    express.static(templatePath)(req, res, next);
});

app.use('/public', (req, res, next) => {
    res.set('Cache-Control', 'public, s-maxage=86400');
    next();
}, express.static(path.join(process.cwd(), 'public')))

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use(previewAuthRouter);
app.use(previewAuthMiddleware);

app.use(storeClosedUnlockRouter);

// CORS must run before the closed guard so dashboard cross-origin /store
// calls can read store_temporarily_closed 403 JSON (and OPTIONS succeeds).
app.use('/store', cors({
    origin: (origin, callback) => callback(null, isAllowedStoreOrigin(origin)),
}));

app.use(storeClosedGuardMiddleware);

app.use('/store/reviews', reviewRoutes);

app.get('/store/search', searchProducts);

// Products listing route
app.get('/store/products/listing', getProductsListing);

// Related products route
app.get('/store/products/related', getRelatedProducts);
app.get('/store/offers/combo', getComboOffers);

// Categories listing route (for footer)
app.get('/store/categories', getCategoriesListing);

// Collections listing route (for footer)
app.get('/store/collections', getCollectionsListing);

// Support policies (for footer)
app.get('/store/policies', getPolicyLinks);

// Postal code lookup (India PIN → city/state)
app.get('/store/postal-lookup', postalLookup);

// Cart routes
app.post('/store/cart', createCartV2);
app.get('/store/cart', getCartV2);
app.post('/store/cart/checkout-context', saveCheckoutContextV2);
app.post('/store/cart/items', addItemToCartV2);
app.post('/store/cart/offers', applyOfferV2);
app.put('/store/cart/items', updateCartItemV2);
app.delete('/store/cart/items', removeCartItemV2);
app.post('/store/coupons/apply', applyCouponV2);
app.post('/store/coupons/remove', removeCouponV2);
app.post('/store/cart/clear', clearCartV2);

// Buy Now: create temporary cart and redirect to checkout
app.get('/buy-now/:productId', buyNow);

// Order routes
app.post('/store/orders', createOrder);
app.post('/store/orders/cancel', cancelOrder);
app.get('/store/orders/:orderId/digital-downloads', getOrderDigitalDownloads);
app.get('/store/orders/:orderId', getOrder);
app.get('/api/public/orders/trackorder', trackOrder);

// Payment routes
app.get('/__internal/payment/process', processGatewayPaymentHandler);

// Store-domain proxy for payment plugin pages (checkout HTML served from site Host)
app.all('/plugins/:pluginId', pluginProxyHandler);
app.all('/plugins/:pluginId/*proxyPath', pluginProxyHandler);

app.get('/assets/sites/:siteId/files/:fileId', async (req, res, next) => {
    try {
        const { siteId, fileId } = req.params;

        let quality = '';

        if (req.query.quality) {
            quality = req.query.quality as string;
        }

        console.log("GET file request - siteId:", siteId, "fileId:", fileId);

        if (!siteId || !fileId) {
            return res.status(400).json({ error: 'Site ID and File ID are required' });
        }

        // Get the file stream and convert to buffer
        const file = await getFile(siteId, fileId, quality);
        if (!file) {
            return res.status(404).json({ error: 'File not found' });
        }

        res.set({
            'Content-Type': file.contentType || 'image/*',
            'Cache-Control': 'public, max-age=31536000', // Cache for 1 year
            'Access-Control-Allow-Origin': '*', // Allow CORS for image access
        });
        res.send(file.bytes);
    } catch (error) {
        logCaught('File read failed', error, { fileId: req.params.fileId }, { siteId: req.params.siteId });
        res.status(500).json({ error: 'Failed to retrieve file' });
    }
})

app.get('/assets/sites/:siteId/styles/:templateId', async (req, res) => {
    let branch = req.query.br as string;
    if (!branch) {
        branch = 'production';
    }

    const { siteId, templateId } = req.params;
    if (!siteId) {
        return res.status(400).json({ error: 'Site ID is required' });
    }

    const styleStr = await getStyle(siteId, templateId, branch);
    if (!styleStr) {
        res.set('Content-Type', 'text/css');
        return res.send('');
    }

    res.set('Content-Type', 'text/css');
    res.send(styleStr);
})

app.get('/store/product/details', async (req, res, next) => {
    res.redirect(301, `/products/${req.query.p}`);
});

app.get('/store/products/details', async (req, res, next) => {
    res.redirect(301, `/products/${req.query.p}`);
});

// Redirect old store routes to new routes
app.get('/store/products', async (req, res, next) => {
    const queryParams = new URLSearchParams();
    if (req.query.category) queryParams.append('category', req.query.category as string);
    if (req.query.collection) queryParams.append('collection', req.query.collection as string);
    if (req.query.q) queryParams.append('q', req.query.q as string);
    if (req.query.keyword) queryParams.append('q', req.query.keyword as string);
    const queryString = queryParams.toString();
    const redirectUrl = queryString ? `/products?${queryString}` : '/products';
    res.redirect(301, redirectUrl);
});

app.get('/store/checkout', async (req, res, next) => {
    res.redirect(301, '/checkout');
});

app.get('/store/orders', async (req, res, next) => {
    if (req.query.orderId) {
        res.redirect(301, `/orders/${req.query.orderId}`);
    } else {
        // No orderId provided, redirect to home page
        res.redirect(301, '/');
    }
});

const template = new Renderer();

function renderArgs(site: any, host: string, extra: Record<string, any> = {}) {
    return {
        hostname: host,
        themePreview: site?.themePreview,
        themeBranch: site?.themeBranch,
        useStagingPages: !!site?.useStagingPages,
        ...extra,
    };
}

function setHtmlCacheControl(res: express.Response, site: any) {
    if (site?.useStagingPages || getStoreClosedPrivateMode()) {
        setCookieGatedNoStore(res);
    } else {
        res.set('Cache-Control', 'public, s-maxage=86400');
    }
}

app.get('/products/:slug', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const { slug } = req.params;
    if (!slug) {
        return next();
    }

    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    const product = await getDb().collection('products').findOne({ siteId: String(site._id), slug: String(slug) }, { projection: { _id: 1 } });
    if (!product) {
        const template = new Renderer();
        const data = await template.render('404', site._id.toString(), renderArgs(site, host));

        if (data) {
            return res.status(404).send(data);
        }

        return next();
    }

    let data: any = null

    data = await template.render('product-details', site._id.toString(), renderArgs(site, host, {
        productSlug: slug,
        cartId: (req as any).cookies?.cartId,
    }));

    setHtmlCacheControl(res, site);
    res.send(data)
});

app.get('/policies/:documentType', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const { documentType } = req.params;
    if (!documentType) {
        return next();
    }

    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    const template = new Renderer();
    const data = await template.render('policy', site._id.toString(), renderArgs(site, host, {
        documentType,
    }));
    if (!data) {
        return next();
    }

    res.send(data);
});

// SEO-friendly policy routes 
app.get('/privacy-policy', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const site = await getSiteFromHost(host);
    if (!site) return next();
    const template = new Renderer();
    const data = await template.render('policy', site._id.toString(), renderArgs(site, host, {
        documentType: 'privacy',
    }));
    if (!data) return next();
    res.send(data);
});

app.get('/terms-and-conditions', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const site = await getSiteFromHost(host);
    if (!site) return next();
    const template = new Renderer();
    const data = await template.render('policy', site._id.toString(), renderArgs(site, host, {
        documentType: 'terms',
    }));
    if (!data) return next();
    res.send(data);
});

app.get('/refund-policy', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const site = await getSiteFromHost(host);
    if (!site) return next();
    const template = new Renderer();
    const data = await template.render('policy', site._id.toString(), renderArgs(site, host, {
        documentType: 'refund',
    }));
    if (!data) return next();
    res.send(data);
});

app.get('/shipping-policy', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const site = await getSiteFromHost(host);
    if (!site) return next();
    const template = new Renderer();
    const data = await template.render('policy', site._id.toString(), renderArgs(site, host, {
        documentType: 'shipping',
    }));
    if (!data) return next();
    res.send(data);
});

app.get('/products', async (req, res, next) => {
    const { host } = getRequestSource(req);

    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    // Extract query parameters
    const category = req.query.category as string | undefined;
    const searchQuery = req.query.q as string | undefined;
    const collection = req.query.collection as string | undefined;

    const template = new Renderer();
    const data = await template.render('list', site._id.toString(), renderArgs(site, host, {
        category,
        keyword: searchQuery,
        collection,
    }));
    if (!data) {
        return next();
    }

    setHtmlCacheControl(res, site);
    res.send(data)
})

app.get('/checkout', async (req, res, next) => {
    const { host } = getRequestSource(req);

    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    const template = new Renderer();
    const data = await template.render('checkout', site._id.toString(), renderArgs(site, host));
    if (!data) {
        return next();
    }

    res.send(data)
});

app.get('/orders/:orderId', async (req, res, next) => {
    const { host } = getRequestSource(req);

    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    const orderId = req.params.orderId;
    const template = new Renderer();
    const data = await template.render('order-details', site._id.toString(), renderArgs(site, host, {
        orderId,
    }));
    if (!data) {
        return next();
    }

    res.send(data)
});

app.get('/cart', async (req, res, next) => {
    const { host } = getRequestSource(req);

    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    const template = new Renderer();
    const data = await template.render('cart', site._id.toString(), renderArgs(site, host));
    if (!data) {
        return next();
    }

    res.send(data);
})

app.get('/sitemap.xml', sitemapHandler);
app.get('/robots.txt', robotsHandler);
app.get('/llms.txt', llmsHandler);

app.get('/', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    let data: any = null

    data = await template.render('home', site._id.toString(), renderArgs(site, host, {
        themePreview: req.query.themePreview as string || site?.themePreview,
        themeBranch: req.query.themeBranch as string || site?.themeBranch,
    }));

    if (!data) {
        return next();
    }
    
    setHtmlCacheControl(res, site);
    res.send(data)
});

// Custom page route handler - handles pages with slugs like /page-1766827556462
app.get('/:pageSlug', async (req, res, next) => {
    const { host } = getRequestSource(req);
    const { pageSlug } = req.params;

    // Skip if this matches a reserved route
    const reservedRoutes = ['products', 'cart', 'checkout', 'orders', 'invoice', 'shipping-label', 'policies', 'privacy-policy', 'terms-and-conditions', 'refund-policy', 'shipping-policy', 'store', 'assets', 'api', 'public', 'plugins'];
    if (reservedRoutes.includes(pageSlug)) {
        return next();
    }
    
    const site = await getSiteFromHost(host);
    if (!site) {
        return next();
    }

    const template = new Renderer();
    const data = await template.render(pageSlug, site._id.toString(), renderArgs(site, host));
    if (!data) {
        return next();
    }
    
    res.send(data);
});

app.use(async (req, res) => {
    const { host } = getRequestSource(req);
    const site = await getSiteFromHost(host);
    if (site) {
        const template = new Renderer();
        const data = await template.render('404', site._id.toString(), renderArgs(site, host));
        if (data) {
            return res.status(404).send(data);
        }
    }

    // Self-hosted before setup: no store exists yet, so send visitors to the admin
    // app, where the owner account and the store are created.
    const adminUrl = standaloneAdminUrl();
    if (!site && adminUrl && (req.method === 'GET' || req.method === 'HEAD') && req.accepts('html')) {
        return res.redirect(302, `${adminUrl}/`);
    }

    const homepageUrl = process.env.BASE_DOMAIN ? `https://${process.env.BASE_DOMAIN}` : '#';
    const siteNotFoundPath = path.join(process.cwd(), 'templates', 'site-not-found.html');
    try {
        let html = fs.readFileSync(siteNotFoundPath, 'utf-8');
        html = html.replace(/__HOME_URL__/g, homepageUrl);
        res.status(404).type('html').send(html);
    } catch (err) {
        logCaught('Site not found page failed', err);
        res.status(404).send('Not Found');
    }
})

// TLS stays on unless MONGO_TLS=false (e.g. the standalone image's local MongoDB).
const mongoTls = (process.env.MONGO_TLS || 'true').trim().toLowerCase() !== 'false';
const mongoClient = new MongoClient(process.env.MONGO_URI || '', mongoTls ? {
    tls: true,
    tlsAllowInvalidCertificates: true,
    tlsAllowInvalidHostnames: true
} : {});
mongoClient.connect()
.then(() => {
    console.log('Connected to Database');
    
    setDb(mongoClient.db());

    app.listen(port, () => {
        console.log(`Example app listening on port ${port}`)
    });
}).catch((error) => {
    logCaught('Database connection failed', error);
});




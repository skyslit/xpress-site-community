import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

if (!process.env.BASE_DOMAIN?.trim()) {
    process.env.BASE_DOMAIN = 'xpress.site';
    console.warn('[config] BASE_DOMAIN was not set; using xpress.site (see env.example)');
}

import express from 'express';
import http from 'http';
import { MongoClient, ObjectId } from 'mongodb';
import morgan from 'morgan';
import { getDb, setDb } from './db';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import moment from 'moment-timezone';
import promClient from 'prom-client';
import { xpressUtils } from '@skyslit/xpress-defense';
import templatesV1Router from './routes/templates/v1';
import storageUploadsRouter from './routes/storage-uploads';
import entitlementsV1Router from './routes/entitlements/v1';
import authV1Router from './routes/auth/v1';
import standaloneAuthRouter from './routes/auth/standalone';
import authAccountRouter from './routes/auth/account';
import authDeviceAndReviewRouter from './routes/auth/device-and-review';
import configV1Router from './routes/config/v1';
import configsCountdownRouter from './routes/configs/countdown';
import sitesV1Router from './routes/sites/v1';
import siteDocumentRouter from './routes/sites/site-document';
import siteDeleteRouter from './routes/sites/site-delete';
import siteAllRouter from './routes/sites/site-all';
import siteCallButtonRouter from './routes/sites/site-call-button';
import siteFormsRouter from './routes/sites/site-forms';
import siteFormBuilderRouter from './routes/sites/site-form-builder';
import publicFormsRouter from './routes/public/public-forms';
import siteLeadsRouter from './routes/sites/site-leads';
import siteUsersRouter from './routes/sites/site-users';
import siteTeamRouter from './routes/sites/site-team';
import siteApiKeysRouter from './routes/sites/site-api-keys';
import siteAuditLogsRouter from './routes/sites/site-audit-logs';
import { auditLogMiddleware } from './lib/audit-log-middleware';
import publicApiV1Router, { publicApiErrorHandler } from './routes/public-api/v1';
import sitePurchasedDomainsRouter from './routes/sites/site-purchased-domains';
import siteWelcomeEmailRouter from './routes/sites/site-welcome-email';
import sitePaymentRouter from './routes/sites/site-payment';
import storeFullSettingsRouter from './routes/sites/store-full-settings';
import siteDomainsRouter from './routes/sites/site-domains';
import mobileAppAnalyticsRouter from './routes/mobile-app-analytics';
import storePaymentMethodsRouter from './routes/sites/store-payment-methods';
import storePaymentMethodsV2Router from './routes/sites/store-payment-methods-v2';
import storeIntegrationConnectRouter from './routes/sites/store-integration-connect';
import storeCouponsRouter from './routes/sites/store-coupons';
import storeOffersRouter from './routes/sites/store-offers';
import storeCatalogRouter from './routes/sites/store-catalog';
import storeProductsRouter from './routes/sites/store-products';
import storeDeliverySettingsRouter from './routes/sites/store-delivery-settings';
import storeShipmentProvidersRouter from './routes/sites/store-shipment-providers';
import shipmentsRecordRouter from './routes/internal/shipments-record';
import storeCustomerDetailsRouter from './routes/sites/store-customer-details';
import storeSavedBoxesRouter from './routes/sites/store-saved-boxes';
import storeCheckoutSettingsRouter from './routes/sites/store-checkout-settings';
import storeTemporarilyClosedRouter from './routes/sites/store-temporarily-closed';
import storeProductSettingsRouter from './routes/sites/store-product-settings';
import storeDisplaySettingsRouter from './routes/sites/store-display-settings';
import storeTaxSettingsRouter from './routes/sites/store-tax-settings';
import storeTradePoliciesRouter from './routes/sites/store-trade-policies';
import storePolicyDocumentsRouter from './routes/sites/store-policy-documents';
import siteWhatsappRouter from './routes/sites/site-whatsapp';
import siteBasicInfoRouter from './routes/sites/site-basic-info';
import siteFaviconSeoRouter from './routes/sites/site-favicon-seo';
import siteAddressContactRouter from './routes/sites/site-address-contact';
import siteSocialLinksRouter from './routes/sites/site-social-links';
import siteAnnouncementsRouter from './routes/sites/site-announcements';
import siteBrandingRouter from './routes/sites/site-branding';
import siteTemplateRouter from './routes/sites/site-template';
import siteBuilderRouter from './routes/sites/site-builder';
import siteWhatsAppWidgetRouter from './routes/sites/site-whatsapp-widget';
import siteIntegrationsRouter from './routes/sites/site-integrations';
import siteCustomScriptsRouter from './routes/sites/site-custom-scripts';
import siteFilesRouter from './routes/sites/site-files';
import siteVideosRouter from './routes/sites/site-videos';
import storeCollectionsRouter from './routes/sites/store-collections';
import storeCategoriesRouter from './routes/sites/store-categories';
import storeOrdersRouter from './routes/sites/store-orders';
import storeAbandonedCartsRouter from './routes/sites/store-abandoned-carts';
import storeReviewsPendingRouter from './routes/sites/store-reviews-pending';
import siteAnalyticsRouter from './routes/sites/site-analytics';
import storeSetupRouter from './routes/sites/store-setup';
import metaCatalogOauthRouter from './routes/oauth/meta-catalog';
import googleMerchantOauthRouter from './routes/oauth/google-merchant';
import instagramOauthRouter from './routes/oauth/instagram';
import instagramProfilesRouter from './routes/instagram/profiles';
import storeSocialSettingsRouter from './routes/sites/store-social-settings';
import previewTargetsV1Router from './routes/preview-targets/v1';
import notificationsRouter from './routes/notifications/v1';
import legalV1Router from './routes/legal/v1';
import paymentsRouter from './routes/payments';
import oauth2V1Router from './routes/oauth2/v1';
import oauthWellKnownRouter from './routes/oauth2/well-known';
import { isOAuthServerEnabled, oauthConsentUrl, oauthIssuer } from './services/oauth/config';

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

const PORT = process.env.PORT || 3081;
const app = express();
const httpServer = http.createServer(app);

app.use((req, res, next) => {
    const end = httpRequestDuration.startTimer();

    res.on('finish', () => {
        const route = req.route?.path
            ? `${req.baseUrl}${req.route.path}`
            : 'unknown';
        httpRequestCounter.inc({
            method: req.method,
            route,
            status_code: res.statusCode
        });
        end({
            method: req.method,
            route,
            status_code: res.statusCode
        });
    });

    next();
});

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

app.use(morgan('dev'));

app.get('/', (req, res) => {
    res.send('Hello World - Xpress API Server, Version: ' + process.env.VERSION);
});

// payment routes (same paths as xpress-payments; hostname stays payments.*)
// Mounted before express.json so /collect/webhook can use express.raw for signature verification.
app.use(paymentsRouter);

app.use(cors({
  exposedHeaders: ['X-Source-File-Id'],
}))
// Local-storage stand-in for S3 presigned PUTs; reads the raw body, so it sits before express.json.
app.use(storageUploadsRouter);
const stashJsonRawBody = (req: express.Request, _res: express.Response, buf: Buffer) => {
    (req as express.Request & { rawBody?: Buffer }).rawBody = buf
}
const defaultJsonParser = express.json({ verify: stashJsonRawBody })
const importJsonParser = express.json({ limit: '5mb', verify: stashJsonRawBody })
const isProductImportJsonPath = (originalUrl: string) => {
    const pathOnly = originalUrl.split('?')[0]
    return (
        pathOnly === '/api/sites/v1/store/manage/products/import' ||
        pathOnly === '/api/sites/v1/store/manage/products/import/validate-rows'
    )
}
app.use((req, res, next) => {
    if (req.method === 'POST' && isProductImportJsonPath(req.originalUrl)) {
        return importJsonParser(req, res, next)
    }
    return defaultJsonParser(req, res, next)
});
app.use(cookieParser());
// Records successful writes made by signed-in users and API keys. See lib/audit-log-middleware.ts.
app.use(auditLogMiddleware);

app.use('/public', express.static(path.join(process.cwd(), 'public')));

app.use('/api/auth/v1', authV1Router);
app.use('/api/auth/v1', standaloneAuthRouter);
app.use('/api/auth/v1', authAccountRouter);
app.use('/api/auth/v1', authDeviceAndReviewRouter);
app.use('/api/config/v1', configV1Router);
app.use('/api/configs', configsCountdownRouter);
app.use('/api/templates/v1', templatesV1Router);
app.use('/api/entitlements/v1', entitlementsV1Router);
app.use('/api/sites/v1', sitesV1Router);
app.use('/api/sites/v1', siteDomainsRouter);
app.use('/api/sites/v1', siteDocumentRouter);
app.use('/api/sites/v1', siteDeleteRouter);
app.use('/api/sites/v1', siteAllRouter);
app.use('/api/sites/v1', siteCallButtonRouter);
app.use('/api/sites/v1', siteFormsRouter);
app.use('/api/sites/v1', siteFormBuilderRouter);
app.use('/api/public/v1', publicFormsRouter);
app.use('/api/sites/v1', siteLeadsRouter);
app.use('/api/sites/v1', siteUsersRouter);
app.use('/api/sites/v1', siteTeamRouter);
app.use('/api/sites/v1', siteApiKeysRouter);
app.use('/api/sites/v1', siteAuditLogsRouter);
app.use('/api/sites/v1', sitePurchasedDomainsRouter);
app.use('/api/sites/v1', siteWelcomeEmailRouter);
app.use('/api/sites/v1', sitePaymentRouter);
app.use('/api/sites/v1', siteFilesRouter);
app.use('/api/sites/v1', siteVideosRouter);
app.use('/api/sites/v1', siteBasicInfoRouter);
app.use('/api/sites/v1', siteFaviconSeoRouter);
app.use('/api/sites/v1', siteAddressContactRouter);
app.use('/api/sites/v1', siteSocialLinksRouter);
app.use('/api/sites/v1', siteAnnouncementsRouter);
app.use('/api/sites/v1', siteBrandingRouter);
app.use('/api/sites/v1', siteTemplateRouter);
app.use('/api/sites/v1', siteBuilderRouter);
app.use('/api/sites/v1', siteWhatsAppWidgetRouter);
app.use('/api/sites/v1/store', storeFullSettingsRouter);
app.use('/api/sites/v1/store', storePaymentMethodsRouter);
app.use('/api/sites/v1/store', storePaymentMethodsV2Router);
app.use('/api/sites/v1/store', storeIntegrationConnectRouter);
app.use('/api/sites/v1/store', storeCollectionsRouter);
app.use('/api/sites/v1/store', storeCategoriesRouter);
app.use('/api/sites/v1/store', storeCouponsRouter);
app.use('/api/sites/v1/store', storeOffersRouter);
app.use('/api/sites/v1/store', storeOrdersRouter);
app.use('/api/sites/v1/store', storeAbandonedCartsRouter);
app.use('/api/sites/v1/store', storeReviewsPendingRouter);
app.use('/api/sites/v1/store', storeCatalogRouter);
app.use('/api/sites/v1/store', storeProductsRouter);
app.use('/api/sites/v1/store', storeDeliverySettingsRouter);
app.use('/api/sites/v1/store', storeShipmentProvidersRouter);
app.use('/__internal', shipmentsRecordRouter);
app.use('/api/sites/v1/store', storeCustomerDetailsRouter);
app.use('/api/sites/v1/store', storeSavedBoxesRouter);
app.use('/api/sites/v1/store', storeCheckoutSettingsRouter);
app.use('/api/sites/v1/store', storeTemporarilyClosedRouter);
app.use('/api/sites/v1/store', storeProductSettingsRouter);
app.use('/api/sites/v1/store', storeDisplaySettingsRouter);
app.use('/api/sites/v1/store', storeTaxSettingsRouter);
app.use('/api/sites/v1/store', storeTradePoliciesRouter);
app.use('/api/sites/v1/store', storePolicyDocumentsRouter);
app.use('/api/sites/v1/store', siteWhatsappRouter);
app.use('/api/sites/v1/store', storeSocialSettingsRouter);
app.use('/api/sites/v1/integrations', siteIntegrationsRouter);
app.use('/api/sites/v1', siteCustomScriptsRouter);
app.use('/api/sites/v1', siteAnalyticsRouter);
app.use('/api/sites/v1', storeSetupRouter);
// Public Meta/GMC OAuth (same paths as xpress-web-app). Verify must be reachable at
// INSTAGRAM_CALLBACK_BASE_URL || https://social.{BASE_DOMAIN} (IdP redirect URI whitelist).
app.use('/api/meta-catalog', metaCatalogOauthRouter);
app.use('/api/google-merchant', googleMerchantOauthRouter);
app.use('/api/instagram', instagramOauthRouter);
app.use('/api/instagram', instagramProfilesRouter);
app.use('/api/preview-targets/v1', previewTargetsV1Router);
app.use('/api/notifications', notificationsRouter);
app.use('/api/legal/v1', legalV1Router);
app.use('/api/mobile-app-analytics', mobileAppAnalyticsRouter);
// Public API for site API keys; see xpress-docs /api.
app.use('/api/v1', publicApiV1Router, publicApiErrorHandler);
// OAuth for apps merchants connect, such as AI assistants through the MCP server. Cloud only.
if (isOAuthServerEnabled()) {
    // Fail at startup, not on the first sign-in, when the URLs are missing.
    console.log(`OAuth server enabled: issuer ${oauthIssuer()}, consent page ${oauthConsentUrl()}`);
    app.use(oauthWellKnownRouter);
    app.use('/api/oauth2/v1', oauth2V1Router);
}

const mongoClient = new MongoClient(process.env.MONGO_URI || '');

mongoClient.connect().then(() => {
    console.log('Connected to Database');

    const db = mongoClient.db();
    
    setDb(db);

    httpServer.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
})
.catch(console.error);

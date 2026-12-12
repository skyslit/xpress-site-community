import path from 'node:path';
import http from 'node:http';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

import express from 'express';
import morgan from 'morgan';
import { MongoClient } from 'mongodb';
import promClient from 'prom-client';
import { setDb } from './db';
import { syncProviderCatalog } from './provider-catalog';
import cashfreeRouter from './pgs/in/cashfree';
import shiprocketRouter from './shipping/in/shiprocket';
import razorpayRouter from './pgs/in/razorpay';
import stripeRouter from './pgs/global/stripe';

promClient.collectDefaultMetrics();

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

const metricsApp = express();
metricsApp.get('/metrics', async (_req, res) => {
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

const PORT = process.env.PORT || 3092;
const app = express();

app.use(morgan('dev'));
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
app.use(express.json());
app.use('/pgs/in/cashfree', cashfreeRouter);
app.use('/shipping/in/shiprocket', shiprocketRouter);
app.use('/pgs/in/razorpay', razorpayRouter);
app.use('/pgs/global/stripe', stripeRouter);

app.get('/', (_req, res) => {
    res.send('Hello World - Xpress Plugins, Version: ' + process.env.VERSION);
});

app.get('/health', (_req, res) => {
    res.json({ ok: true });
});

const mongoClient = new MongoClient(process.env.MONGO_URI || '');

mongoClient.connect().then(() => {
    console.log('Connected to Database');
    setDb(mongoClient.db());
    return syncProviderCatalog();
}).then(() => {
    app.listen(PORT, () => {
        console.log(`xpress-plugins listening on :${PORT}`);
    });
}).catch((error) => {
    console.error('Failed to connect to Database', error);
    process.exit(1);
});

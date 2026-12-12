require('dotenv').config();

import express from 'express';
import http from 'http';
import { MongoClient, ObjectId } from 'mongodb';
import morgan from 'morgan';
import { getDb, setDb } from './db';
import cors from 'cors';
import { getMediaStorage } from './lib/storage';
import { chat } from './chat';
import { xpressQueue } from '@skyslit/xpress-defense';
import { getWebsiteData } from './website-to-markdown';
import { PAPER_SIZES, parseOrderDocumentUrl, renderOrderDocument } from './pdf';
import moment from 'moment';
import chunk from 'lodash.chunk';
import promClient from 'prom-client';
import { xpressSecurity } from '@skyslit/xpress-defense';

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

const PORT = process.env.PORT || 3000;
const app = express();
const httpServer = http.createServer(app);

const MAX_RUNNING_INSTANCES = 5;

app.use((req, res, next) => {
    const end = httpRequestDuration.startTimer();

    res.on('finish', () => {
        const route = req.route?.path || 'unknown';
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
app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.send('Hello World - AI Services, Version: ' + process.env.VERSION);
});

app.post('/api/v1/worker/reconcile-review-ratings', async (req, res) => {
    const job = await xpressQueue.createJob(null, 'calculate-avg-review', JSON.stringify({}), 1);
    await xpressQueue.pushToQueue('calculate-avg-review', job, undefined, undefined, {
        durable: true,
        expires: 60000,
        maxLength: 1,
        arguments: {
            'x-overflow': 'drop-head'
        }
    });

    res.json({
        success: true
    });
})

app.get('/api/v1/worker/order-processing', async (req, res) => {
    const pendingOrders = await getDb().collection('orders').find({
        createdAt: {
            $lt: new Date(Date.now() - 0 * 60 * 1000),
            $gte: new Date(Date.now() - 60 * 60 * 1000)
        },
        'paymentMethodPayload.orderId': { $exists: true, $nin: [null, ''] },
        status: 'pending',
    }).project({ _id: 1 }).toArray();

    console.log('Pending orders', pendingOrders.length);
    if (pendingOrders.length > 0) {
        const job = await xpressQueue.createJob(null, 'order-processing', JSON.stringify({ pendingOrders }), 1);
        await xpressQueue.pushToQueue('order-processing', job);
    }

    res.send('ACK');
})

app.post('/api/v1/worker/status', xpressSecurity.acl.expressAuthMiddleware([{ urlPath: '*', access: 'authorized' }]), async (req, res) => {
    const { jobId, siteId } = req.body;
    const job = await getDb().collection('jobs').findOne({ _id: ObjectId.createFromHexString(jobId), siteId });
    res.json(job);
});

app.post('/api/v1/builder/enqueue', xpressSecurity.acl.expressAuthMiddleware([{ urlPath: '*', access: 'authorized' }]), async (req, res) => {
    const { siteId, onlyGeneratePages } = req.body;
    const { userId } = (req as any).__xpressAccessResult?.tokenPayload;

    if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    const existingJob = await getDb().collection('jobs').findOne({ siteId, queueName: 'site-builder-queue', finalStatus: { $nin: ['completed', 'failed'] } });

    if (existingJob) {
        res.json(existingJob);
        return;
    }

    const job = await xpressQueue.createJob(siteId, 'site-builder-queue', JSON.stringify({ siteId, onlyGeneratePages, userId }), 3);
    await xpressQueue.pushToQueue(job.queueName, job);
    res.json(job);
})

app.post('/api/v1/chat', async (req, res) => {
    try {
        const { message, threadId, siteId } = req.body;

        try {
            const { stream, cancel } = await chat(siteId, message, threadId);

            res.on('close', () => {
                console.log('Response closed');
                cancel();
            });

            res.setHeader('Content-Type', 'text/plain');
            res.setHeader('Transfer-Encoding', 'chunked');
            res.setHeader('Cache-Control', 'no-cache');

            const reader = stream.getReader();
            await (async () => {
                try {
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) {
                            res.end();
                            break;
                        }
                        res.write(value);
                    }
                } catch (error) {
                    res.end();
                }
            })();
        } catch (e: any) {
            throw e;
        }
    } catch (e) {
        console.error(e);
        res.status(500).send(e.message);
    } finally {

    }
});

app.get('/api/v1/chat/thread/:threadId', async (req, res) => {
    const { threadId } = req.params;
    const thread = await getDb().collection('chat_threads').findOne({ _id: ObjectId.createFromHexString(threadId) });
    res.json(thread);
})

app.get('/api/v1/website-to-markdown/:siteId', async (req, res) => {
    const { siteId } = req.params;
    const markdown = await getWebsiteData(siteId);
    res.send(markdown);
})

// Invoices and shipping labels. `url` names the document as a storefront path
// (/invoice or /shipping-label?siteId=…&orderId=…); callers (admin, storefront,
// mobile app) build it that way. Only the path and ids are read: the PDF is built
// from the database with pdfmake, and nothing is fetched from that URL.
// Stored with each cached PDF. Bump it when the layout changes so cached PDFs
// are rebuilt instead of served in the old layout.
const PDF_ENGINE = 'pdfmake-1';

app.get('/api/v1/pdf', async (req, res) => {
    const url = typeof req.query.url === 'string' ? req.query.url : '';
    const target = parseOrderDocumentUrl(url);
    if (!target) {
        return res.status(400).json({ message: 'Invalid URL' });
    }

    const paperSize = typeof req.query.paperSize === 'string' && req.query.paperSize ? req.query.paperSize : 'A4';
    if (!PAPER_SIZES.includes(paperSize)) {
        return res.status(400).json({ message: 'Invalid paper size' });
    }

    const force = String(req.query.force).toLowerCase() === 'true';

    let fileName = typeof req.query.fileName === 'string'
        ? req.query.fileName.replace(/["\\\r\n]/g, '').trim()
        : '';
    if (fileName && !fileName.endsWith('.pdf')) {
        fileName = `${fileName}.pdf`;
    }
    const sendHeaders = () => {
        res.setHeader('Content-Type', 'application/pdf');
        if (fileName) {
            res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        }
    };

    try {
        const pdfCollection = getDb().collection('pdfs');
        let pdfDoc: any = await pdfCollection.findOne({ url, paperSize });
        // Entries from another engine (e.g. the old Chromium renderer, which could
        // cache a storefront 404 page) are rebuilt, not served.
        if (pdfDoc && force === false && pdfDoc.engine === PDF_ENGINE) {
            try {
                const cached = await getMediaStorage().getStream(`pdfs/${String(pdfDoc._id)}`);
                sendHeaders();
                cached.pipe(res);
                return;
            } catch {
                // Not in storage any more: build it again below.
            }
        }

        const pdf = await renderOrderDocument(target.kind, target.siteId, target.orderId, paperSize);
        if (!pdf) {
            return res.status(404).json({ message: 'Order not found' });
        }

        if (!pdfDoc) {
            pdfDoc = { url, paperSize, createdAt: new Date() };
            const inserted = await pdfCollection.insertOne(pdfDoc);
            pdfDoc._id = inserted.insertedId;
        }
        // Same key as before, so a stale file is overwritten rather than orphaned;
        // the entry is marked current only once the new file is stored.
        await getMediaStorage().put(`pdfs/${String(pdfDoc._id)}`, pdf, { contentType: 'application/pdf' });
        if (pdfDoc.engine !== PDF_ENGINE) {
            await pdfCollection.updateOne(
                { _id: pdfDoc._id },
                { $set: { engine: PDF_ENGINE, updatedAt: new Date() } },
            );
        }

        sendHeaders();
        res.send(pdf);
    } catch (error) {
        console.error('PDF generation failed', error);
        if (!res.headersSent) res.status(500).json({ message: 'Failed to generate PDF' });
    }
});

const mongoClient = new MongoClient(process.env.MONGO_URI || '');

mongoClient.connect().then(() => {
    console.log('Connected to Database');

    setDb(mongoClient.db());

    httpServer.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
})
    .catch(console.error);

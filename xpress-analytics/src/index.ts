require('dotenv').config();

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

app.get('/', (req, res) => {
    res.send('Hello World - Analytics, Version: ' + process.env.VERSION);
});

app.use(cors());
// Page-hide flushes from the storefront send JSON as text/plain to avoid a CORS preflight.
app.use(express.json({ type: ['application/json', 'text/plain'] }));
app.use(cookieParser());

async function getSession(sid: string, websiteId: string) {
    const db = getDb();

    let session: any = null;

    const now = moment.utc().toDate();

    if (sid) {
        session = await db.collection('user_sessions').findOne({ _id: ObjectId.createFromHexString(sid), websiteId });
    }

    if (!session) {
        session = {
            createdAtUtc: now,
            websiteId
        }

        const op = await db.collection('user_sessions').insertOne(session);

        session._id = op.insertedId;
    }

    return session;
}

app.post('/api/v1/init', async (req, res) => {
    const { websiteId, xpress_sid } = req.body;

    if (!websiteId) {
        return res.status(400).send('Website ID is required');
    }
    
    const session = await getSession(xpress_sid, websiteId);

    res.json({
        xpress_sid: session._id.toString()
    });
});

const getSessionById = async (sessionId: string) => {
    const db = getDb();
    const session: any = await db.collection('user_sessions').findOne({ _id: ObjectId.createFromHexString(sessionId) });
    return session;
}

app.post('/api/v1/events', async (req, res) => {
    const { sessionId, items, trackerId } = req.body;

    if (!sessionId) {
        return res.status(400).send('Session ID is required');
    }

    if (!items || items?.length <= 0) {
        return res.status(400).send('Items are required');
    }

    if (trackerId) {
        const db = getDb();
        const op = await db.collection('tracker_unique_visits').updateOne({
            sessionId,
            trackerId
        }, {
            $setOnInsert: {
                createdAt: new Date()
            }
        }, { upsert: true });

        if (op.upsertedCount === 1) {
            await db.collection('instagram-post-trackers').updateOne({
                _id: ObjectId.createFromHexString(trackerId)
            }, {
                $inc: {
                    uniqueVisits: 1
                }
            });
        }
    }

    const db = getDb();
    await db.collection('user_events').insertMany(items.map((item: any) => {
        item.sessionId = sessionId;
        item.trackerId = trackerId;
        return item;
    }));

    for (const item of items) {
        switch (item?.type) {
            case 'attach_ip': {
                await db.collection('analytics_attached_origins').insertOne({
                    sessionId,
                    ip: item.payload,
                    createdAtUtc: moment.utc().toDate()
                });
                break;
            }
            case 'attach_identity': {   
                await db.collection('analytics_attached_identities').insertOne({
                    sessionId,
                    identity: item.payload,
                    createdAtUtc: moment.utc().toDate()
                });

                try {
                    let socialEnquiryId: string = '';
                    let trackerId: string = '';
                    let instagramUserName: string = '';

                    if (item?.payload?.eq) {
                        socialEnquiryId = item?.payload?.eq;
                        if (socialEnquiryId) {
                            const enquiry: any = await db.collection('instagram-enquiries-v2').findOne({
                                _id: ObjectId.createFromHexString(socialEnquiryId),
                            });
                            if (enquiry) {
                                instagramUserName = enquiry?.senderUsername || null;
                            }
                        }
                    }

                    if (item?.payload?.trk) {
                        trackerId = item?.payload?.trk;
                    }

                    await db.collection('user_sessions').updateOne({
                        _id: ObjectId.createFromHexString(sessionId)
                    }, {
                        $set: {
                            identity: {
                                ...item.payload,
                                instagramUserName,
                                socialEnquiryId,
                                trackerId,
                            }
                        }
                    });
                } catch (e) {
                    console.error('Error attaching identity', e);
                }

                break;
            }
            case 'product_view': {
                const { productId, siteId } = item.payload;

                const session = await getSessionById(sessionId);
                const productViewAnalytics = db.collection('analytics_product_views');
                const op = await productViewAnalytics.updateOne({
                    productId,
                    siteId,
                    sessionId
                }, {
                    $set: {
                        instagramUserName: session?.identity?.instagramUserName || null,
                        identified: session?.identity?.instagramUserName ? true : false
                    },
                    $setOnInsert: {
                        createdAt: moment.utc().toDate()
                    }
                }, { upsert: true });

                if (op.upsertedCount === 1) {
                    const product = await db.collection('products').findOne({
                        _id: ObjectId.createFromHexString(productId),
                        siteId
                    });

                    if (product) {
                        const metrics = await db.collection('product_metrics').findOneAndUpdate(
                            { productId, siteId }, // your filter
                            [
                                {
                                    $set: {
                                        totalViews: { $add: [{ $ifNull: ['$totalViews', product?.totalViews || 0] }, 1] }
                                    }
                                }
                            ],
                            { upsert: true, returnDocument: 'after' }
                        );
    
                        let name = session?.identity?.instagramUserName || null;
                        let message = `${metrics.totalViews} ${metrics.totalViews === 1 ? 'person' : 'people'} viewed ${product?.name}`;
    
                        if (name) {
                            const others = metrics.totalViews - 1;
                            message = others > 0
                                ? `${name} and ${others} ${others === 1 ? 'other' : 'others'} viewed ${product?.name}`
                                : `${name} viewed ${product?.name}`;
                        }
                        
                        const now = moment.tz('Asia/Kolkata');
                        const key = `product-view/${product._id.toString()}/${now.format('YYYY-MM-DD')}`;
    
                        await xpressUtils.sendNotification({
                            siteId,
                            title: 'You have new visitors',
                            message,
                            cardType: 'product_view',
                            action: 'navigate_to_screen',
                            notificationKey: key,
                            ttlInSeconds: 12 * 60 * 60, // 12 hours
                            priority: 'normal',
                            sound: name ? 'default' : null,
                            interruptionLevel: name ? 'active' : 'passive',
                            payload: {
                                defaultImage: product?.images[0] || null,
                                name,
                                totalViews: metrics.totalViews,
                                productName: product?.name,
                                screen: 'ProductDetailsV2',
                                params: {
                                    product: {
                                        _id: product._id.toString(),
                                        name: product?.name,
                                    }
                                }
                            }
                        })
                    }

                }

                break;
            }
            case 'add_to_cart': {
                const { productId, trackerId, siteId } = item.payload;
                if (trackerId) {
                    const tracker = await db.collection('instagram-post-trackers').findOne({
                        _id: ObjectId.createFromHexString(trackerId),
                        siteId
                    });

                    if (tracker) {
                        const shouldTrackProduct = (tracker?.productIdsToLink || []).includes(productId);
                        if (shouldTrackProduct === true) {
                            const op = await db.collection('tracker_cart_interactions').updateOne({
                                trackerId,
                                sessionId
                            }, {
                                $setOnInsert: {
                                    createdAt: moment.utc().toDate()
                                }
                            }, { upsert: true });

                            if (op.upsertedCount === 1) {
                                await db.collection('instagram-post-trackers').updateOne({
                                    _id: ObjectId.createFromHexString(trackerId)
                                }, {
                                    $inc: {
                                        uniqueCartInteractions: 1
                                    }
                                });
                            }
                        }
                    }
                }

                const session = await getSessionById(sessionId);
                const addedToCartAnalytics = db.collection('analytics_added_to_cart');
                const op = await addedToCartAnalytics.updateOne({
                    productId,
                    siteId,
                    sessionId
                }, {
                    $set: {
                        instagramUserName: session?.identity?.instagramUserName || null,
                        identified: session?.identity?.instagramUserName ? true : false
                    },
                    $setOnInsert: {
                        createdAt: moment.utc().toDate()
                    }
                }, { upsert: true });

                if (op.upsertedCount === 1) {
                    const product = await db.collection('products').findOne({
                        _id: ObjectId.createFromHexString(productId),
                        siteId
                    });

                    if (product) {
                        const metrics = await db.collection('product_metrics').findOneAndUpdate(
                            { productId, siteId }, // your filter
                            [
                                {
                                    $set: {
                                        totalAddedToCart: { $add: [{ $ifNull: ['$totalAddedToCart', product?.totalAddedToCart || 0] }, 1] }
                                    }
                                }
                            ],
                            { upsert: true, returnDocument: 'after' }
                        );
                    }
                }

                break;
            }
            default: {
                break;
            }
        }
    }

    res.send('Event received');
});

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

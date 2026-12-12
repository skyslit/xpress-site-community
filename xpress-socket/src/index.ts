require('dotenv').config();

import express from 'express';
import http from 'http';
import morgan from 'morgan';
import { createClient } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server } from 'socket.io';
import promClient from 'prom-client';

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

const PORT = process.env.PORT || 3091;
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
app.use(express.json());

const io = new Server(httpServer, {
    transports: ['websocket', 'polling'],
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: true,
    }
});

new promClient.Gauge({
    name: 'socket_connected_clients',
    help: 'Number of Socket.IO clients connected to this process',
    collect() {
        this.set(io.of('/').sockets.size);
    },
});

const EDITOR_PREVIEW_PREFIX = 'editor-preview:';

function parseJoin(payload: unknown): { room: string; role?: string } | null {
    if (typeof payload === 'string' && payload) {
        return { room: payload };
    }
    if (payload && typeof payload === 'object' && 'room' in payload) {
        const room = (payload as { room?: unknown }).room;
        const role = (payload as { role?: unknown }).role;
        if (typeof room === 'string' && room) {
            return { room, role: typeof role === 'string' ? role : undefined };
        }
    }
    return null;
}

function editorPreviewSiteId(room: string): string | null {
    if (!room.startsWith(EDITOR_PREVIEW_PREFIX)) return null;
    const siteId = room.slice(EDITOR_PREVIEW_PREFIX.length);
    if (!siteId || siteId.startsWith('viewers:')) return null;
    return siteId;
}

function previewRoom(siteId: string) {
    return `editor-preview:${siteId}`;
}

function viewersRoom(siteId: string) {
    return `editor-preview-viewers:${siteId}`;
}

async function broadcastPreviewPresence(siteId: string) {
    const sockets = await io.in(viewersRoom(siteId)).fetchSockets();
    io.to(previewRoom(siteId)).emit('editor-preview-presence', {
        siteId,
        previewCount: sockets.length,
    });
}

io.on("connection", (socket) => {
    // ...
    console.log('A client connected: ', socket.id);

    socket.on('join', async (payload) => {
        const parsed = parseJoin(payload);
        if (!parsed) return;
        socket.join(parsed.room);

        const siteId = editorPreviewSiteId(parsed.room);
        if (!siteId) return;

        if (parsed.role === 'preview') {
            socket.data.role = 'preview';
            socket.data.siteId = siteId;
            socket.join(viewersRoom(siteId));
            await broadcastPreviewPresence(siteId);
            return;
        }

        if (parsed.role === 'editor') {
            socket.data.role = 'editor';
            socket.data.siteId = siteId;
            await broadcastPreviewPresence(siteId);
        }
    });

    socket.on('leave', async (payload) => {
        const parsed = parseJoin(payload);
        if (!parsed) return;
        socket.leave(parsed.room);

        const siteId = socket.data.siteId || editorPreviewSiteId(parsed.room);
        if (!siteId) return;

        if (parsed.role === 'preview' || socket.data.role === 'preview') {
            socket.leave(viewersRoom(siteId));
            await broadcastPreviewPresence(siteId);
        }
    });

    socket.on('message', (message) => {
        console.log('Message received: ', message);
        socket.emit('message', 'Hello from server');
    });

    socket.on('editor-preview-update', (data) => {
        if (!data?.siteId) return;
        io.to(`editor-preview:${data.siteId}`).emit('editor-preview-update', data);
    });

    socket.on('editor-preview-scroll', (data) => {
        if (!data?.siteId) return;
        if (!data?.blockId && !data?.scrollToTop) return;
        io.to(`editor-preview:${data.siteId}`).emit('editor-preview-scroll', data);
    });

    socket.on('editor-preview-nudge', (data) => {
        if (!data?.siteId) return;
        io.to(`editor-preview:${data.siteId}`).emit('editor-preview-nudge', data);
    });

    socket.on('editor-preview-follow-lock', (data) => {
        if (!data?.siteId) return;
        io.to(`editor-preview:${data.siteId}`).emit('editor-preview-follow-lock', data);
    });

    socket.on('editor-preview-navigate', (data) => {
        if (!data?.siteId || typeof data.path !== 'string') return;
        io.to(`editor-preview:${data.siteId}`).emit('editor-preview-navigate', data);
    });

    socket.on('disconnect', async () => { 
        console.log('A client disconnected: ', socket.id);
        const siteId = socket.data.siteId;
        if (siteId) {
            await broadcastPreviewPresence(siteId);
        }
    });
});

app.post('/api/v1/events/emit', (req, res) => {
    const { room, event, data } = req.body;
    console.log('data', data);
    io.to(room).emit(event, data);
    res.send('Event emitted');
});

app.get('/', (req, res) => {
    res.send('xpress - socket, Version: ' + process.env.VERSION);
});

async function start() {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
        throw new Error('REDIS_URL is not set');
    }

    const pubClient = createClient({ url: redisUrl });
    const subClient = pubClient.duplicate();

    pubClient.on('error', (err) => console.error('Redis pub client error', err));
    subClient.on('error', (err) => console.error('Redis sub client error', err));

    await Promise.all([pubClient.connect(), subClient.connect()]);
    console.log('Connected to Redis');

    io.adapter(createAdapter(pubClient, subClient));

    httpServer.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
}

start().catch(console.error);

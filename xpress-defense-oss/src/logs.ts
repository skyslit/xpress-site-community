import { AsyncLocalStorage } from 'node:async_hooks';
import { format } from 'node:util';
import { getInternalSecretKey } from './access-control';

type LogLevel = 'info' | 'warn' | 'error';
type LogSource = 'app' | 'console' | 'uncaughtException' | 'unhandledRejection';

type LogContext = {
    siteId: string | null;
    userId: string | null;
};

type LogInput = {
    siteId?: string | null;
    userId?: string | null;
    message: string;
    data?: Record<string, unknown> | null;
    level?: LogLevel;
    source?: LogSource;
};

type QueuedLog = {
    ts: string;
    pod: string;
    level: LogLevel;
    source: LogSource;
    siteId: string | null;
    userId: string | null;
    message: string;
    data: Record<string, unknown> | null;
};

const FLUSH_MS = 3000;
const FLUSH_TIMEOUT_MS = 2500;
const BATCH_SIZE = 50;
const MAX_QUEUE = 2000;
const MAX_MESSAGE = 8000;
const MAX_DATA_CHARS = 32 * 1024;
const MAX_ID = 128;

const context = new AsyncLocalStorage<LogContext>();
const queue: QueuedLog[] = [];

let started = false;
let shuttingDown = false;
let fatalInProgress = false;
let capturing = false;
let warnedMissingProject = false;
let timer: NodeJS.Timeout | null = null;
let flushChain: Promise<void> = Promise.resolve();
let originalError: (...args: unknown[]) => void = console.error.bind(console);
let originalWarn: (...args: unknown[]) => void = console.warn.bind(console);

function endpoint() {
    return (process.env.XPRESS_LOGGER_URL || '').trim().replace(/\/$/, '');
}

function projectName() {
    return (process.env.XPRESS_LOG_PROJECT || '').trim();
}

function normalizeId(value: string | null | undefined) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    return trimmed.slice(0, MAX_ID);
}

function clampData(value: unknown): Record<string, unknown> | null {
    if (value == null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) return null;
    try {
        const encoded = JSON.stringify(value);
        if (encoded.length > MAX_DATA_CHARS) return { truncated: true };
        return value as Record<string, unknown>;
    } catch {
        return { truncated: true };
    }
}

function enqueue(input: {
    level: LogLevel;
    source: LogSource;
    message: string;
    data?: Record<string, unknown> | null;
    siteId?: string | null;
    userId?: string | null;
}) {
    if (!endpoint()) return;
    if (!projectName()) {
        if (!warnedMissingProject) {
            warnedMissingProject = true;
            originalError('xpressLogs requires XPRESS_LOG_PROJECT');
        }
        return;
    }
    const stored = context.getStore();
    queue.push({
        ts: new Date().toISOString(),
        pod: process.env.HOSTNAME?.trim() || 'unknown',
        level: input.level,
        source: input.source,
        siteId: input.siteId !== undefined ? normalizeId(input.siteId) : (stored?.siteId ?? null),
        userId: input.userId !== undefined ? normalizeId(input.userId) : (stored?.userId ?? null),
        message: input.message.slice(0, MAX_MESSAGE),
        data: clampData(input.data),
    });
    if (queue.length > MAX_QUEUE) {
        queue.splice(0, queue.length - MAX_QUEUE);
    }
}

function captureConsole(level: 'error' | 'warn', args: unknown[]) {
    if (capturing) return;
    capturing = true;
    try {
        const errors = args
            .filter((arg): arg is Error => arg instanceof Error)
            .map((error) => ({
                name: error.name,
                message: error.message,
                stack: error.stack,
            }));
        enqueue({
            level,
            source: 'console',
            message: format(...args),
            data: errors.length > 0 ? { errors } : null,
        });
    } catch (error) {
        try {
            originalError('xpressLogs console capture failed', error);
        } catch {
            // ignore
        }
    } finally {
        capturing = false;
    }
}

function ensureTimer() {
    if (timer || !endpoint()) return;
    timer = setInterval(() => {
        void flush();
    }, FLUSH_MS);
    timer.unref();
}

async function postBatch(batch: QueuedLog[]) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FLUSH_TIMEOUT_MS);
    try {
        const response = await fetch(`${endpoint()}/v1/logs`, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                'x-internal-secret-key': getInternalSecretKey(),
            },
            body: JSON.stringify({
                project: projectName(),
                logs: batch,
            }),
            signal: controller.signal,
        });
        if (response.ok) return 'ok' as const;
        if (response.status === 400 || response.status === 413) {
            originalError('xpressLogs dropped a batch', response.status);
            return 'drop' as const;
        }
        originalError('xpressLogs flush failed', response.status);
        return 'retry' as const;
    } catch (error) {
        originalError('xpressLogs flush failed', error);
        return 'retry' as const;
    } finally {
        clearTimeout(timeout);
    }
}

function takeBatch() {
    const batch: QueuedLog[] = [];
    let size = 2;
    for (const entry of queue) {
        if (batch.length >= BATCH_SIZE) break;
        const encoded = JSON.stringify(entry);
        if (batch.length > 0 && size + encoded.length + 1 > 800_000) break;
        batch.push(entry);
        size += encoded.length + 1;
    }
    return batch;
}

async function drain() {
    const deadline = Date.now() + FLUSH_TIMEOUT_MS;
    while (queue.length > 0 && Date.now() < deadline) {
        const batch = takeBatch();
        if (batch.length === 0) return;
        const result = await postBatch(batch);
        if (result === 'retry') return;
        const sent = new Set(batch);
        const remaining = queue.filter((entry) => !sent.has(entry));
        queue.splice(0, queue.length, ...remaining);
    }
}

function flush() {
    if (!endpoint()) return Promise.resolve();
    const run = flushChain.then(() => drain());
    flushChain = run.then(() => undefined, () => undefined);
    return run;
}

function describeReason(reason: unknown) {
    if (reason instanceof Error) {
        return {
            message: reason.message || reason.name || 'Unhandled error',
            data: clampData({
                name: reason.name,
                message: reason.message,
                stack: reason.stack,
            }),
        };
    }
    const message = typeof reason === 'string' ? reason : format(reason);
    return {
        message: message || 'unhandledRejection',
        data: null,
    };
}

async function handleFatal(source: 'uncaughtException' | 'unhandledRejection', reason: unknown) {
    if (fatalInProgress) {
        process.exit(1);
        return;
    }
    fatalInProgress = true;
    try {
        const described = describeReason(reason);
        enqueue({
            level: 'error',
            source,
            message: described.message,
            data: described.data,
        });
        await flush();
    } catch (error) {
        try {
            originalError('xpressLogs fatal capture failed', error);
        } catch {
            // ignore
        }
    } finally {
        process.exit(1);
    }
}

async function shutdown(code: number) {
    if (shuttingDown) return;
    shuttingDown = true;
    if (timer) {
        clearInterval(timer);
        timer = null;
    }
    try {
        await flush();
    } catch (error) {
        try {
            originalError('xpressLogs shutdown flush failed', error);
        } catch {
            // ignore
        }
    } finally {
        process.exit(code);
    }
}

function start() {
    if (started || !endpoint()) return;
    started = true;
    originalError = console.error.bind(console);
    originalWarn = console.warn.bind(console);
    console.error = ((...args: unknown[]) => {
        try {
            originalError(...args);
        } catch {
            // ignore
        }
        captureConsole('error', args);
    }) as typeof console.error;
    console.warn = ((...args: unknown[]) => {
        try {
            originalWarn(...args);
        } catch {
            // ignore
        }
        captureConsole('warn', args);
    }) as typeof console.warn;
    process.on('uncaughtException', (error) => {
        void handleFatal('uncaughtException', error);
    });
    process.on('unhandledRejection', (reason) => {
        void handleFatal('unhandledRejection', reason);
    });
    process.on('SIGTERM', () => {
        void shutdown(0);
    });
    process.on('SIGINT', () => {
        void shutdown(0);
    });
    ensureTimer();
}

function log(input: LogInput) {
    if (!endpoint()) return;
    ensureTimer();
    try {
        enqueue({
            level: input.level ?? 'info',
            source: input.source ?? 'app',
            message: typeof input.message === 'string' ? input.message : format(input.message),
            data: input.data,
            siteId: input.siteId,
            userId: input.userId,
        });
    } catch (error) {
        try {
            originalError('xpressLogs log failed', error);
        } catch {
            // ignore
        }
    }
}

function setContext(partial: { siteId?: string | null; userId?: string | null }) {
    const stored = context.getStore();
    if (stored) {
        if (partial.siteId !== undefined) stored.siteId = normalizeId(partial.siteId);
        if (partial.userId !== undefined) stored.userId = normalizeId(partial.userId);
        return;
    }
    context.enterWith({
        siteId: partial.siteId !== undefined ? normalizeId(partial.siteId) : null,
        userId: partial.userId !== undefined ? normalizeId(partial.userId) : null,
    });
}

function requestMiddleware(_req: unknown, _res: unknown, next: (err?: unknown) => void) {
    context.run({ siteId: null, userId: null }, () => next());
}

export const xpressLogs = {
    start,
    log,
    flush,
    setContext,
    requestMiddleware,
};

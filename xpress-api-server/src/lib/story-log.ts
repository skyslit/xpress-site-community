import { xpressLogs } from '@skyslit/xpress-defense';

type StoryIds = Record<string, unknown>;

function reasonOf(error: unknown) {
    if (error instanceof Error) return error.message || 'failed';
    if (typeof error === 'string' && error.trim()) return error;
    return 'failed';
}

function nameOf(error: unknown) {
    if (error instanceof Error && error.name) return error.name;
    return 'Error';
}

function setLogSite(siteId: string | null | undefined) {
    if (siteId) xpressLogs.setContext({ siteId });
}

function cleanData(data?: StoryIds | null) {
    const ids: StoryIds = {};
    if (!data) return ids;
    for (const [key, value] of Object.entries(data)) {
        if (value == null || value === '') continue;
        ids[key] = value;
    }
    return ids;
}

export function logInfo(
    step: string,
    data?: StoryIds | null,
    options?: { siteId?: string | null },
) {
    const siteId = options?.siteId;
    if (siteId) setLogSite(siteId);
    const ids = cleanData(data);
    xpressLogs.log({
        level: 'info',
        message: step,
        data: Object.keys(ids).length > 0 ? ids : null,
    });
}

export function logCaught(
    step: string,
    error: unknown,
    data?: StoryIds | null,
    options?: { level?: 'error' | 'warn'; siteId?: string | null },
) {
    const siteId = options?.siteId;
    if (siteId) setLogSite(siteId);
    const ids = cleanData(data);
    xpressLogs.log({
        level: options?.level ?? 'error',
        message: step,
        data: {
            name: nameOf(error),
            reason: reasonOf(error).slice(0, 1000),
            ...ids,
        },
    });
}

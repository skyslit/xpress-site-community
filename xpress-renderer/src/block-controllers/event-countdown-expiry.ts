/** Parses an ISO 8601 expiry datetime string. */
export function parseExpiryAtMs(expiryAt: unknown): number | null {
    if (typeof expiryAt !== "string" || !expiryAt.trim()) {
        return null;
    }

    const ms = Date.parse(expiryAt.trim());
    return Number.isNaN(ms) ? null : ms;
}

export function resolveBlockExpiryAt(data: Record<string, unknown> | undefined): unknown {
    return data?.expiryAt ?? data?.expiryAtIst;
}

export function isExpiryPassed(expiryAt: unknown, nowMs: number = Date.now()): boolean {
    const expiryMs = parseExpiryAtMs(expiryAt);
    if (expiryMs === null) {
        return false;
    }

    return nowMs > expiryMs;
}

export function expiryAtToUnixSeconds(expiryAt: unknown): number | null {
    const expiryMs = parseExpiryAtMs(expiryAt);
    if (expiryMs === null) {
        return null;
    }

    return Math.floor(expiryMs / 1000);
}

export function getDefaultExpiryAt(nowMs: number = Date.now()): string {
    const expiry = new Date(nowMs + 30 * 24 * 60 * 60 * 1000);
    expiry.setHours(23, 59, 59, 999);
    return expiry.toISOString();
}

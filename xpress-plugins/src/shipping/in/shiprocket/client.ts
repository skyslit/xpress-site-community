import { getDb } from '../../../db'

type TokenPayload = {
    token: string
}

type QueueCallback = {
    resolve: (token: string) => void
    reject: (error: unknown) => void
}

type SiteQueueState = {
    isRefreshing: boolean
    queue: QueueCallback[]
}

const siteQueues = new Map<string, SiteQueueState>()

function getSiteQueue(siteId: string): SiteQueueState {
    let state = siteQueues.get(siteId)
    if (!state) {
        state = { isRefreshing: false, queue: [] }
        siteQueues.set(siteId, state)
    }
    return state
}

function processSiteQueue(siteId: string, error: unknown | null, token: string | null) {
    const state = getSiteQueue(siteId)
    state.queue.forEach(({ resolve, reject }) => {
        if (error || !token) reject(error ?? new Error('Failed to refresh Shiprocket token'))
        else resolve(token)
    })
    state.queue = []
    state.isRefreshing = false
}

async function getNewToken(siteId: string): Promise<TokenPayload | null> {
    const creds = await getDb().collection('shiprocket-creds').findOne({ siteId })
    if (!creds || typeof creds.email !== 'string' || typeof creds.password !== 'string') {
        throw new Error('Shiprocket credentials not found')
    }
    const response = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: creds.email, password: creds.password }),
    })
    if (!response.ok) return null
    return await response.json() as TokenPayload
}

async function refreshTokenForSite(siteId: string): Promise<string> {
    const state = getSiteQueue(siteId)
    if (state.isRefreshing) {
        return new Promise<string>((resolve, reject) => {
            state.queue.push({ resolve, reject })
        })
    }
    state.isRefreshing = true
    try {
        const tokenPayload = await getNewToken(siteId)
        if (!tokenPayload?.token) throw new Error('Failed to obtain Shiprocket token')
        await getDb().collection('shiprocket_tokens').findOneAndUpdate(
            { siteId },
            {
                $set: { payload: tokenPayload, updatedAt: new Date() },
                $setOnInsert: { siteId, createdAt: new Date() },
            },
            { upsert: true },
        )
        processSiteQueue(siteId, null, tokenPayload.token)
        return tokenPayload.token
    } catch (error) {
        processSiteQueue(siteId, error, null)
        throw error
    }
}

async function resolveAuthToken(siteId: string): Promise<string> {
    const tokenDoc = await getDb().collection('shiprocket_tokens').findOne({ siteId })
    const token = tokenDoc && typeof tokenDoc.payload === 'object'
        ? (tokenDoc.payload as { token?: string }).token
        : ''
    if (token) return token
    return refreshTokenForSite(siteId)
}

export class ShiprocketRequestError extends Error {
    response: { data: any; status: number }

    constructor(message: string, status: number, data: any) {
        super(message)
        this.response = { data, status }
    }
}

async function shiprocketRequest(siteId: string, method: string, url: string, body?: unknown, retry = false): Promise<{ data: any }> {
    const token = retry ? await refreshTokenForSite(siteId) : await resolveAuthToken(siteId)
    const response = await fetch(url, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (response.status === 401 && !retry) return shiprocketRequest(siteId, method, url, body, true)
    const data = await response.json().catch(() => null)
    if (!response.ok) {
        const message = typeof data?.message === 'string' ? data.message : 'Shiprocket request failed'
        throw new ShiprocketRequestError(message, response.status, data)
    }
    return { data }
}

export function shiprocketGet(siteId: string, url: string, query?: Record<string, unknown>) {
    const target = new URL(url)
    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (value !== undefined && value !== null) target.searchParams.set(key, String(value))
        }
    }
    return shiprocketRequest(siteId, 'GET', target.toString())
}

export function shiprocketPost(siteId: string, url: string, body?: unknown) {
    return shiprocketRequest(siteId, 'POST', url, body ?? {})
}

import { getDb } from '../../../db'

const COLLECTION = 'site-credentials'
const API_VERSION = '2025-01-01'

export type CashfreeEnvironment = 'sandbox' | 'production'

export type CashfreeKeys = {
    clientId: string
    clientSecret: string
    environment: CashfreeEnvironment
}

export function cashfreeApiBase(environment: CashfreeEnvironment): string {
    return environment === 'production'
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg'
}

export async function testCashfreeCredentials(
    clientId: string,
    clientSecret: string,
    environment: CashfreeEnvironment,
): Promise<boolean> {
    try {
        const response = await fetch(`${cashfreeApiBase(environment)}/orders/xpress-connection-check`, {
            method: 'GET',
            headers: {
                'x-client-id': clientId,
                'x-client-secret': clientSecret,
                'x-api-version': API_VERSION,
                accept: 'application/json',
            },
        })
        if (response.status === 404) return true
        if (response.status === 401 || response.status === 403) return false
        const body = await response.json().catch(() => null) as { type?: string; code?: string } | null
        const marker = `${body?.type || ''} ${body?.code || ''}`.toLowerCase()
        if (marker.includes('auth')) return false
        return response.ok
    } catch (error) {
        console.error('Error testing Cashfree credentials:', error)
        return false
    }
}

export async function saveCashfreeCredentials(
    siteId: string,
    clientId: string,
    clientSecret: string,
    environment: CashfreeEnvironment,
): Promise<void> {
    await getDb().collection(COLLECTION).updateOne(
        { siteId },
        {
            $set: {
                siteId,
                cashfreeClientId: clientId,
                cashfreeClientSecret: clientSecret,
                cashfreeEnvironment: environment,
                updatedAt: new Date(),
            },
        },
        { upsert: true },
    )
}

export async function getCashfreeKeys(siteId: string): Promise<CashfreeKeys | null> {
    const credentials = await getDb().collection(COLLECTION).findOne(
        { siteId },
        { projection: { cashfreeClientId: 1, cashfreeClientSecret: 1, cashfreeEnvironment: 1 } },
    )
    const clientId = typeof credentials?.cashfreeClientId === 'string' ? credentials.cashfreeClientId.trim() : ''
    const clientSecret = typeof credentials?.cashfreeClientSecret === 'string' ? credentials.cashfreeClientSecret.trim() : ''
    const environment = credentials?.cashfreeEnvironment === 'production' ? 'production' : 'sandbox'
    if (!clientId || !clientSecret) return null
    if (credentials?.cashfreeEnvironment !== 'sandbox' && credentials?.cashfreeEnvironment !== 'production') return null
    return { clientId, clientSecret, environment }
}

export async function getCashfreeConnectionStatus(siteId: string): Promise<{ connected: boolean }> {
    return { connected: (await getCashfreeKeys(siteId)) !== null }
}

export async function disconnectCashfree(siteId: string): Promise<{ connected: false }> {
    await getDb().collection(COLLECTION).updateOne(
        { siteId },
        {
            $unset: {
                cashfreeClientId: '',
                cashfreeClientSecret: '',
                cashfreeEnvironment: '',
            },
            $set: { updatedAt: new Date() },
        },
    )
    return { connected: false }
}

import { getDb } from '../../../db'

const CREDS = 'shiprocket-creds'
const TOKENS = 'shiprocket_tokens'
const ORDERS = 'shiprocket_orders'

export type ShiprocketConnectionTestResult = {
    success: boolean
    orders: 'enabled' | 'disabled'
    settings: 'enabled' | 'disabled'
    courier: 'enabled' | 'disabled'
    errors: string[]
}

async function shiprocketLogin(email: string, password: string): Promise<string | null> {
    try {
        const response = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
        })
        if (!response.ok) return null
        const data = await response.json() as { token?: string }
        return data.token ?? null
    } catch {
        return null
    }
}

async function shiprocketGet<T>(path: string, accessToken: string): Promise<T | null> {
    try {
        const response = await fetch(`https://apiv2.shiprocket.in/v1/external${path}`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (!response.ok) return null
        return await response.json() as T
    } catch {
        return null
    }
}

export async function testShiprocketConnection(email: string, password: string): Promise<ShiprocketConnectionTestResult> {
    const result: ShiprocketConnectionTestResult = {
        success: false,
        orders: 'disabled',
        settings: 'disabled',
        courier: 'disabled',
        errors: [],
    }

    const accessToken = await shiprocketLogin(email, password)
    if (!accessToken) {
        result.errors.push('Invalid email or password')
        return result
    }

    const ordersResponse = await shiprocketGet<{ data?: unknown[] }>('/orders?page=1&per_page=5', accessToken)
    if (Array.isArray(ordersResponse?.data)) result.orders = 'enabled'
    else result.errors.push('Please give access to Orders module in Shiprocket')

    const settingsResponse = await shiprocketGet<{ data?: { company_name?: string } }>('/settings/company/pickup', accessToken)
    if (typeof settingsResponse?.data?.company_name === 'string') result.settings = 'enabled'
    else result.errors.push('Please give access to Settings module in Shiprocket')

    const courierResponse = await shiprocketGet<{ data?: { available_courier_companies?: unknown[] } }>(
        '/courier/serviceability?pickup_postcode=110001&delivery_postcode=110002&cod=1&weight=0.5',
        accessToken,
    )
    if (Array.isArray(courierResponse?.data?.available_courier_companies)) result.courier = 'enabled'
    else result.errors.push('Please give access to Courier module in Shiprocket')

    result.success = result.orders === 'enabled' && result.settings === 'enabled' && result.courier === 'enabled'
    return result
}

export async function saveShiprocketCredentials(siteId: string, email: string, password: string): Promise<void> {
    await getDb().collection(CREDS).updateOne(
        { siteId },
        {
            $set: { email, password, updatedAt: new Date() },
            $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true },
    )
}

export async function shiprocketConnected(siteId: string): Promise<boolean> {
    const creds = await getDb().collection(CREDS).findOne({ siteId }, { projection: { _id: 1 } })
    return Boolean(creds)
}

export async function disconnectShiprocket(siteId: string): Promise<void> {
    await Promise.all([
        getDb().collection(CREDS).deleteOne({ siteId }),
        getDb().collection(TOKENS).deleteOne({ siteId }),
    ])
}

export async function cleanupShiprocket(siteId: string): Promise<void> {
    await Promise.all([
        getDb().collection(CREDS).deleteMany({ siteId }),
        getDb().collection(TOKENS).deleteMany({ siteId }),
        getDb().collection(ORDERS).deleteMany({ siteId }),
    ])
}

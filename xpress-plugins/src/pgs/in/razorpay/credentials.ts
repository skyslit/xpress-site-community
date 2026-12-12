import { getDb } from '../../../db'

const COLLECTION = 'site-credentials'

export async function testRazorpayCredentials(keyId: string, keySecret: string): Promise<boolean> {
    try {
        const response = await fetch('https://api.razorpay.com/v1/payments', {
            method: 'GET',
            headers: {
                Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
                'Content-Type': 'application/json',
            },
        })
        return response.status !== 401
    } catch (error) {
        console.error('Error testing Razorpay credentials:', error)
        return false
    }
}

export async function saveRazorpayCredentials(
    siteId: string,
    keyId: string,
    keySecret: string,
): Promise<void> {
    await getDb().collection(COLLECTION).updateOne(
        { siteId },
        {
            $set: {
                siteId,
                razorpayKeyId: keyId,
                razorpayKeySecret: keySecret,
                updatedAt: new Date(),
            },
        },
        { upsert: true },
    )
}

export async function getRazorpayKeys(
    siteId: string,
): Promise<{ keyId: string; keySecret: string } | null> {
    const credentials = await getDb().collection(COLLECTION).findOne(
        { siteId },
        { projection: { razorpayKeyId: 1, razorpayKeySecret: 1 } },
    )
    const keyId = typeof credentials?.razorpayKeyId === 'string' ? credentials.razorpayKeyId.trim() : ''
    const keySecret = typeof credentials?.razorpayKeySecret === 'string' ? credentials.razorpayKeySecret.trim() : ''
    if (!keyId || !keySecret) return null
    return { keyId, keySecret }
}

export async function getRazorpayConnectionStatus(siteId: string): Promise<{ connected: boolean }> {
    return { connected: (await getRazorpayKeys(siteId)) !== null }
}

export async function disconnectRazorpay(siteId: string): Promise<{ connected: false }> {
    await getDb().collection(COLLECTION).updateOne(
        { siteId },
        {
            $unset: {
                razorpayKeyId: '',
                razorpayKeySecret: '',
            },
            $set: {
                updatedAt: new Date(),
            },
        },
    )
    return { connected: false }
}

import { getDb } from '../../../db'

const COLLECTION = 'site-credentials'

export async function testStripeCredentials(secretKey: string): Promise<boolean> {
    try {
        const response = await fetch('https://api.stripe.com/v1/balance', {
            method: 'GET',
            headers: { Authorization: `Bearer ${secretKey}` },
        })
        return response.ok
    } catch (error) {
        console.error('Error testing Stripe credentials:', error)
        return false
    }
}

export async function saveStripeCredentials(siteId: string, secretKey: string): Promise<void> {
    await getDb().collection(COLLECTION).updateOne(
        { siteId },
        {
            $set: {
                siteId,
                stripeSecretKey: secretKey,
                updatedAt: new Date(),
            },
        },
        { upsert: true },
    )
}

export async function getStripeSecret(siteId: string): Promise<string | null> {
    const credentials = await getDb().collection(COLLECTION).findOne(
        { siteId },
        { projection: { stripeSecretKey: 1 } },
    )
    const secretKey = typeof credentials?.stripeSecretKey === 'string' ? credentials.stripeSecretKey.trim() : ''
    return secretKey || null
}

export async function getStripeConnectionStatus(siteId: string): Promise<{ connected: boolean }> {
    return { connected: (await getStripeSecret(siteId)) !== null }
}

export async function disconnectStripe(siteId: string): Promise<{ connected: false }> {
    await getDb().collection(COLLECTION).updateOne(
        { siteId },
        {
            $unset: { stripeSecretKey: '' },
            $set: { updatedAt: new Date() },
        },
    )
    return { connected: false }
}

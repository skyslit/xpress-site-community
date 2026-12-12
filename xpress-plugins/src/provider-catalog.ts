import { getDb } from './db'
import { pluginsPublicUrl } from './public-url'

type CatalogEntry = {
    collection: 'payment_methods' | 'shipment_providers'
    /** Router mount path in index.ts; the entry's baseUrl is <public url><path>. */
    path: string
    /** Env var holding the HMAC secret shared with the API (the doc's hashSecret). */
    secretEnv: string
    doc: {
        id: string
        name: string
        description: string
        label?: string
        icon: string
        features: string[]
        includedCountries: string[]
        excludedCountries: string[]
    }
}

const CATALOG: CatalogEntry[] = [
    {
        collection: 'payment_methods',
        path: '/pgs/in/razorpay',
        secretEnv: 'RAZORPAY_HASH_SECRET',
        doc: {
            id: 'razorpay',
            name: 'Razorpay',
            description: 'Accepts Rupay, credit cards, UPI, and netbanking',
            label: 'Pay Online',
            icon: 'card-outline',
            features: ['UPI', 'Credit Card', 'Net Banking'],
            includedCountries: ['IN'],
            excludedCountries: [],
        },
    },
    {
        collection: 'payment_methods',
        path: '/pgs/global/stripe',
        secretEnv: 'STRIPE_HASH_SECRET',
        doc: {
            id: 'stripe',
            name: 'Stripe',
            description: 'Accepts, credit cards, UPI, and netbanking',
            label: 'Pay Online',
            icon: 'card-outline',
            features: ['UPI', 'Credit Card', 'Net Banking'],
            includedCountries: [
                'AE', 'AT', 'AU', 'BE', 'BG', 'BR', 'CA', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI',
                'FR', 'GB', 'GR', 'HR', 'HU', 'IE', 'IT', 'JP', 'LI', 'LT', 'LU', 'LV', 'MT', 'MX', 'MY',
                'NL', 'NO', 'NZ', 'PL', 'PT', 'RO', 'SE', 'SG', 'SI', 'SK', 'TH', 'US', 'IN',
            ],
            excludedCountries: [],
        },
    },
    {
        collection: 'payment_methods',
        path: '/pgs/in/cashfree',
        secretEnv: 'CASHFREE_HASH_SECRET',
        doc: {
            id: 'cashfree',
            name: 'Cashfree',
            description: 'Accepts, credit cards, UPI, and netbanking',
            label: 'Pay Online',
            icon: 'card-outline',
            features: ['UPI', 'Credit Card', 'Net Banking'],
            includedCountries: ['IN'],
            excludedCountries: [],
        },
    },
    {
        collection: 'shipment_providers',
        path: '/shipping/in/shiprocket',
        secretEnv: 'SHIPROCKET_HASH_SECRET',
        doc: {
            id: 'shiprocket',
            name: 'Shiprocket',
            description: 'Send Across India',
            icon: 'card-outline',
            features: [],
            includedCountries: ['*'],
            excludedCountries: [],
        },
    },
]

/**
 * Registers this service's providers in the catalogue collections the API and
 * storefront read (payment_methods, shipment_providers), on every boot.
 * Upserts by `id`; catalogue fields are reset to the values above, and baseUrl
 * and hashSecret come from this service's environment. A provider without its
 * secret is skipped: an empty hashSecret would break connect.
 * Never throws: the plugins still serve requests if this fails.
 */
export async function syncProviderCatalog(): Promise<void> {
    const publicUrl = pluginsPublicUrl()
    if (!publicUrl) {
        console.warn('Provider catalogue not synced: set PLUGINS_PUBLIC_URL or BASE_DOMAIN')
        return
    }

    for (const entry of CATALOG) {
        const hashSecret = (process.env[entry.secretEnv] || '').trim()
        if (!hashSecret) {
            console.warn(`Provider catalogue: skipped ${entry.doc.id} (${entry.secretEnv} is not set)`)
            continue
        }
        const baseUrl = `${publicUrl}${entry.path}`
        try {
            await getDb().collection(entry.collection).updateOne(
                { id: entry.doc.id },
                { $set: { ...entry.doc, baseUrl, hashSecret } },
                { upsert: true },
            )
            console.log(`Provider catalogue: ${entry.collection}/${entry.doc.id} -> ${baseUrl}`)
        } catch (error) {
            console.error(`Provider catalogue: failed to sync ${entry.doc.id}`, error)
        }
    }
}

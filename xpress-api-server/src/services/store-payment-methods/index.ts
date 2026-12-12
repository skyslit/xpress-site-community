import { getDb } from '../../db'
import { loadCatalogSnapshots } from '../payment-methods-v2'
import {
  DEFAULT_PAYMENT_METHODS,
  type PaymentMethodRecord,
} from './schemas'

export function validatePaymentMethodsBusinessRules(
  paymentMethods: PaymentMethodRecord[],
): string | null {
  for (const method of paymentMethods) {
    if (!method.extraChargeEnabled) continue

    if (method.extraChargeType !== 'fixed' && method.extraChargeType !== 'percentage') {
      return `Invalid extraChargeType for method ${method.id}`
    }

    if (typeof method.extraChargeValue !== 'number' || Number.isNaN(method.extraChargeValue)) {
      return `extraChargeValue must be a number for method ${method.id}`
    }

    if (method.extraChargeValue < 0) {
      return `extraChargeValue cannot be negative for method ${method.id}`
    }

    if (method.extraChargeType === 'percentage' && method.extraChargeValue > 100) {
      return `extraChargeValue percentage cannot exceed 100 for method ${method.id}`
    }
  }

  const hasEnabledOnlineMethod = paymentMethods.some(
    (method) => method.id !== 'cod' && method.isEnabled,
  )

  for (const method of paymentMethods) {
    if (method.id !== 'cod' || !method.prePaymentEnabled) continue

    if (!hasEnabledOnlineMethod) {
      return 'At least one online payment method must be enabled to use COD pre-payment'
    }

    if (method.prePaymentType !== 'fixed' && method.prePaymentType !== 'percentage') {
      return 'Invalid prePaymentType for COD'
    }

    if (typeof method.prePaymentValue !== 'number' || Number.isNaN(method.prePaymentValue)) {
      return 'prePaymentValue must be a number for COD'
    }

    if (method.prePaymentValue <= 0) {
      return 'prePaymentValue must be greater than 0 for COD'
    }

    if (method.prePaymentType === 'percentage' && method.prePaymentValue > 100) {
      return 'prePaymentValue percentage cannot exceed 100 for COD'
    }
  }

  if (!paymentMethods.some((method) => method.isEnabled)) {
    return 'At least one payment method must be enabled'
  }

  return null
}

export async function getPaymentMethods(siteId: string): Promise<PaymentMethodRecord[]> {
  const storeSettings = await getDb().collection('store-settings').findOne({ siteId })

  if (!storeSettings?.paymentMethods || !Array.isArray(storeSettings.paymentMethods)) {
    return DEFAULT_PAYMENT_METHODS.map((method) => ({ ...method }))
  }

  return storeSettings.paymentMethods as PaymentMethodRecord[]
}

async function withCatalogSnapshots(
  paymentMethods: PaymentMethodRecord[],
): Promise<PaymentMethodRecord[]> {
  const snapshots = await loadCatalogSnapshots(paymentMethods.map((method) => method.id))
  if (snapshots.size === 0) return paymentMethods

  return paymentMethods.map((method) => {
    if (method.id === 'cod' || method.id === 'upi') return method
    const snapshot = snapshots.get(method.id)
    if (!snapshot) return method
    return {
      ...method,
      name: snapshot.name,
      // Keep site description so merchants can customize checkout subtitle.
      // Checkout falls back to catalog description when this is empty.
      icon: snapshot.icon,
      features: snapshot.features,
    }
  })
}

export async function putPaymentMethods(
  siteId: string,
  paymentMethods: PaymentMethodRecord[],
): Promise<{ modifiedCount: number; upsertedId: unknown }> {
  const nextMethods = await withCatalogSnapshots(paymentMethods)
  const ruleError = validatePaymentMethodsBusinessRules(nextMethods)
  if (ruleError) {
    throw Object.assign(new Error(ruleError), { status: 400 })
  }

  const result = await getDb().collection('store-settings').updateOne(
    { siteId },
    {
      $set: {
        siteId,
        paymentMethods: nextMethods,
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  )

  return {
    modifiedCount: result.modifiedCount,
    upsertedId: result.upsertedId ?? null,
  }
}

async function testRazorpayCredentials(keyId: string, keySecret: string): Promise<boolean> {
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
  const isValid = await testRazorpayCredentials(keyId, keySecret)
  if (!isValid) {
    throw Object.assign(
      new Error('Connection test failed. Please check your Razorpay credentials.'),
      { status: 400 },
    )
  }

  const db = getDb()

  await db.collection('site-credentials').updateOne(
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

  const storeSettings = await db.collection('store-settings').findOne({ siteId })

  if (storeSettings?.paymentMethods && Array.isArray(storeSettings.paymentMethods)) {
    const updatedPaymentMethods = (storeSettings.paymentMethods as PaymentMethodRecord[]).map(
      (method) => (method.id === 'razorpay' ? { ...method, isConnected: true } : method),
    )

    await db.collection('store-settings').updateOne(
      { siteId },
      {
        $set: {
          paymentMethods: updatedPaymentMethods,
          updatedAt: new Date(),
        },
      },
    )
    return
  }

  const defaultWithRazorpayConnected = DEFAULT_PAYMENT_METHODS.map((method) =>
    method.id === 'razorpay' ? { ...method, isConnected: true } : { ...method },
  )

  await db.collection('store-settings').updateOne(
    { siteId },
    {
      $set: {
        siteId,
        paymentMethods: defaultWithRazorpayConnected,
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  )
}

export async function getRazorpayCredentialStatus(siteId: string): Promise<{
  hasCredentials: boolean
  updatedAt?: Date
}> {
  const credentials = await getDb().collection('site-credentials').findOne({ siteId })

  if (!credentials?.razorpayKeyId || !credentials?.razorpayKeySecret) {
    return { hasCredentials: false }
  }

  return {
    hasCredentials: true,
    updatedAt: credentials.updatedAt as Date | undefined,
  }
}

function isValidUpiValue(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length >= 3 && trimmed.length <= 50
}

export async function saveUpiCredentials(siteId: string, upiId: string): Promise<void> {
  if (!isValidUpiValue(upiId)) {
    throw Object.assign(
      new Error('Please enter a valid UPI ID or Phone Number (3-50 characters)'),
      { status: 400 },
    )
  }

  const db = getDb()
  const storeSettings = await db.collection('store-settings').findOne({ siteId })

  const baseMethods: PaymentMethodRecord[] =
    storeSettings?.paymentMethods && Array.isArray(storeSettings.paymentMethods)
      ? (storeSettings.paymentMethods as PaymentMethodRecord[])
      : DEFAULT_PAYMENT_METHODS.map((method) => ({ ...method }))

  const updatedPaymentMethods = baseMethods.map((method) =>
    method.id === 'upi' ? { ...method, isConnected: true, upiId: upiId.trim() } : method,
  )

  await db.collection('store-settings').updateOne(
    { siteId },
    {
      $set: {
        siteId,
        paymentMethods: updatedPaymentMethods,
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  )
}

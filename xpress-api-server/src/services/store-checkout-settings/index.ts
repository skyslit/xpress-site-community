import { getDb } from '../../db'
import {
  CHECKOUT_NOTE_MAX_LENGTH,
  DEFAULT_CHECKOUT_SETTINGS,
  type CheckoutSettings,
} from './schemas'

const COLLECTION = 'store-settings'

function serviceError(message: string, status = 400): Error & { status: number } {
  const err = new Error(message) as Error & { status: number }
  err.status = status
  return err
}

function normalizeCheckoutSettings(raw: unknown): CheckoutSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CHECKOUT_SETTINGS }
  }

  const settings = raw as Record<string, unknown>
  const note = typeof settings.checkoutNote === 'string' ? settings.checkoutNote : ''

  return {
    enableCheckoutNote: Boolean(settings.enableCheckoutNote),
    checkoutNote: note.slice(0, CHECKOUT_NOTE_MAX_LENGTH),
    allowCustomerNote: settings.allowCustomerNote !== false,
    makeEmailOptional: settings.makeEmailOptional === true,
    enableSecondaryPhone: settings.enableSecondaryPhone === true,
    secondaryPhoneRequired: settings.secondaryPhoneRequired === true,
  }
}

export async function getCheckoutSettings(siteId: string): Promise<CheckoutSettings> {
  const storeSettings = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId }, { projection: { checkoutSettings: 1, _id: 0 } })

  if (!storeSettings?.checkoutSettings) {
    return { ...DEFAULT_CHECKOUT_SETTINGS }
  }

  return normalizeCheckoutSettings(storeSettings.checkoutSettings)
}

export async function putCheckoutSettings(
  siteId: string,
  checkoutSettings: {
    enableCheckoutNote: boolean
    checkoutNote: string
    allowCustomerNote?: boolean
    makeEmailOptional?: boolean
    enableSecondaryPhone?: boolean
    secondaryPhoneRequired?: boolean
  },
): Promise<{ checkoutSettings: CheckoutSettings; modifiedCount: number }> {
  const existing = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId }, { projection: { checkoutSettings: 1, _id: 0 } })

  if (!existing) {
    throw serviceError('Store settings not found', 404)
  }

  const prev = normalizeCheckoutSettings(existing.checkoutSettings)
  const normalizedSettings: CheckoutSettings = {
    enableCheckoutNote: checkoutSettings.enableCheckoutNote,
    checkoutNote: checkoutSettings.checkoutNote.trim(),
    allowCustomerNote: checkoutSettings.allowCustomerNote ?? prev.allowCustomerNote,
    makeEmailOptional: checkoutSettings.makeEmailOptional ?? prev.makeEmailOptional,
    enableSecondaryPhone: checkoutSettings.enableSecondaryPhone ?? prev.enableSecondaryPhone,
    secondaryPhoneRequired: checkoutSettings.secondaryPhoneRequired ?? prev.secondaryPhoneRequired,
  }

  const result = await getDb().collection(COLLECTION).updateOne(
    { siteId },
    {
      $set: {
        checkoutSettings: normalizedSettings,
        updatedAt: new Date(),
      },
    },
  )

  return {
    checkoutSettings: normalizedSettings,
    modifiedCount: result.modifiedCount,
  }
}

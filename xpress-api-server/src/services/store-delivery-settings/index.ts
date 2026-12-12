import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { validateAndBuildStoreAddress } from '../site-creation/validate-address'
import type {
  DeliveryOptionRecord,
  DeliverySettingsResponse,
  InternationalOptionRecord,
  StoreAddressInput,
  StoreAddressRecord,
} from './schemas'

const COLLECTION = 'delivery-settings'

function serviceError(message: string, status = 400): Error & { status: number } {
  const err = new Error(message) as Error & { status: number }
  err.status = status
  return err
}

function normalizeConditionalRates(
  rates: DeliveryOptionRecord['conditionalRates'],
  isIndia: boolean,
): DeliveryOptionRecord['conditionalRates'] {
  return rates.map((rate, index) => {
    const isBaseFare = index === 0
    const isLastItem =
      !isBaseFare && index === rates.length - 1 && rate.upperRangeGrams === undefined
    const withinDistrict = Number(rate.withinDistrict) || 0
    return {
      ...rate,
      withinDistrict,
      // Non-India: single fee lives on withinDistrict; unused zone fields stay 0
      withinState: isIndia ? Number(rate.withinState) || 0 : 0,
      outOfState: isIndia ? Number(rate.outOfState) || 0 : 0,
      ...(isBaseFare ? { isBaseFare: true } : {}),
      ...(isLastItem ? { isLastItem: true } : {}),
    }
  })
}

function withDispatchTimesAsDates(
  dispatchSettings: NonNullable<DeliveryOptionRecord['dispatchSettings']>,
): NonNullable<DeliveryOptionRecord['dispatchSettings']> {
  return {
    dispatchDays: dispatchSettings.dispatchDays,
    // Mongo stores Date objects (same as legacy Next delivery-settings route)
    dispatchTime: dispatchSettings.dispatchTime
      .map((t) => moment.utc(t).toDate())
      .filter((d) => !Number.isNaN(d.getTime())),
    timerBeforeInHours: dispatchSettings.timerBeforeInHours,
  }
}

async function resolveSiteIsIndia(siteId: string): Promise<boolean> {
  const site = await getDb()
    .collection('sites')
    .findOne({ _id: new ObjectId(siteId) }, { projection: { 'meta.countryCode': 1 } })
  const code = String(site?.meta?.countryCode ?? '').trim().toUpperCase()
  // Missing countryCode → India (legacy stores)
  return !code || code === 'IN'
}

function normalizeDeliveryOptions(
  options: DeliveryOptionRecord[],
  isIndia: boolean,
): DeliveryOptionRecord[] {
  const normalized = options.map((opt) => ({
    ...opt,
    id: opt.id?.trim() || `opt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: opt.title.trim(),
    description: opt.description ?? '',
    offerFreeDelivery: opt.offerFreeDelivery ?? false,
    minOrderValue: Number(opt.minOrderValue) || 0,
    enabled: opt.enabled !== false,
    expectedDeliveryDays:
      opt.expectedDeliveryDays != null ? Number(opt.expectedDeliveryDays) : undefined,
    hideExpectedDeliveryEta: opt.hideExpectedDeliveryEta === true,
    ...(opt.dispatchSettings
      ? { dispatchSettings: withDispatchTimesAsDates(opt.dispatchSettings) }
      : {}),
    conditionalRates: normalizeConditionalRates(opt.conditionalRates, isIndia),
  }))

  const defaultIndex = normalized.findIndex((opt) => opt.isDefault === true)
  if (normalized.length === 0) return normalized

  if (defaultIndex < 0) {
    normalized[0] = { ...normalized[0], isDefault: true }
    for (let i = 1; i < normalized.length; i++) {
      normalized[i] = { ...normalized[i], isDefault: false }
    }
    return normalized
  }

  return normalized.map((opt, index) => ({
    ...opt,
    isDefault: index === defaultIndex,
  }))
}

function validateDeliveryOptionsBusinessRules(
  deliveryOptions: DeliveryOptionRecord[],
): string | null {
  if (deliveryOptions.length === 0) {
    return 'At least one delivery option is required'
  }

  for (const opt of deliveryOptions) {
    if (!opt.title.trim()) {
      return 'Each delivery option must have a title'
    }
    if (!opt.conditionalRates?.length) {
      return 'Each delivery option must have at least one rate'
    }
  }

  const primaryCount = deliveryOptions.filter((opt) => opt.isDefault === true).length
  if (primaryCount !== 1) {
    return 'Exactly one delivery option must be marked as primary'
  }

  const primary = deliveryOptions.find((opt) => opt.isDefault === true)
  if (primary?.enabled === false) {
    return 'The primary delivery option cannot be disabled'
  }

  return null
}

export async function getDeliverySettings(siteId: string): Promise<DeliverySettingsResponse> {
  const doc = await getDb().collection(COLLECTION).findOne({ siteId })

  if (!doc) {
    return {
      deliveryOptions: [],
      storeAddress: null,
      internationalOption: null,
    }
  }

  return {
    deliveryOptions: (doc.deliveryOptions as DeliveryOptionRecord[]) ?? [],
    storeAddress: (doc.storeAddress as StoreAddressRecord | undefined) ?? null,
    internationalOption: (doc.internationalOption as InternationalOptionRecord | undefined) ?? null,
  }
}

export async function putDeliveryOptions(
  siteId: string,
  deliveryOptions: DeliveryOptionRecord[],
): Promise<{ success: true; message: string; deliveryOptions: DeliveryOptionRecord[] }> {
  const isIndia = await resolveSiteIsIndia(siteId)
  const normalized = normalizeDeliveryOptions(deliveryOptions, isIndia)
  const ruleError = validateDeliveryOptionsBusinessRules(normalized)
  if (ruleError) {
    throw serviceError(ruleError)
  }

  const updatedAt = moment.utc().toDate()
  const existing = await getDb().collection(COLLECTION).findOne({ siteId })

  if (!existing) {
    await getDb().collection(COLLECTION).insertOne({
      siteId,
      deliveryOptions: normalized,
      updatedAt,
    })
    return {
      success: true,
      message: 'Delivery settings created',
      deliveryOptions: normalized,
    }
  }

  await getDb()
    .collection(COLLECTION)
    .updateOne({ siteId }, { $set: { deliveryOptions: normalized, updatedAt } })

  return {
    success: true,
    message: 'Delivery settings updated',
    deliveryOptions: normalized,
  }
}

export async function putStoreAddress(
  siteId: string,
  addressInput: StoreAddressInput,
): Promise<{ success: true; storeAddress: StoreAddressRecord }> {
  const site = await getDb()
    .collection('sites')
    .findOne({ _id: new ObjectId(siteId) }, { projection: { 'meta.countryCode': 1 } })

  const validated = await validateAndBuildStoreAddress({
    ...addressInput,
    countryCode: site?.meta?.countryCode,
  })
  if ('error' in validated) {
    throw serviceError(validated.error)
  }

  const storeAddress: StoreAddressRecord = validated.storeAddress
  const updatedAt = moment.utc().toDate()
  const existing = await getDb().collection(COLLECTION).findOne({ siteId })

  if (!existing) {
    await getDb().collection(COLLECTION).insertOne({
      siteId,
      deliveryOptions: [],
      storeAddress,
      updatedAt,
    })
  } else {
    await getDb().collection(COLLECTION).updateOne(
      { siteId },
      { $set: { storeAddress, updatedAt } },
    )
  }

  return { success: true, storeAddress }
}

export async function putInternationalOption(
  siteId: string,
  internationalOption: InternationalOptionRecord,
): Promise<{ success: true; internationalOption: InternationalOptionRecord }> {
  const normalized: InternationalOptionRecord = {
    internationalFee: Number(internationalOption.internationalFee) || 0,
    ...(internationalOption.expectedDeliveryDays != null &&
    internationalOption.expectedDeliveryDays >= 0
      ? { expectedDeliveryDays: internationalOption.expectedDeliveryDays }
      : {}),
    ...(internationalOption.hideExpectedDeliveryEta === true
      ? { hideExpectedDeliveryEta: true }
      : {}),
    ...(internationalOption.offerFreeDelivery === true
      ? { offerFreeDelivery: true }
      : {}),
    ...(internationalOption.offerFreeDelivery === true &&
    internationalOption.minOrderValue != null
      ? { minOrderValue: Number(internationalOption.minOrderValue) || 0 }
      : {}),
    ...(internationalOption.disableInternationalDelivery === true
      ? { disableInternationalDelivery: true }
      : {}),
  }

  const updatedAt = moment.utc().toDate()
  const existing = await getDb().collection(COLLECTION).findOne({ siteId })

  if (!existing) {
    await getDb().collection(COLLECTION).insertOne({
      siteId,
      deliveryOptions: [],
      internationalOption: normalized,
      updatedAt,
    })
  } else {
    await getDb().collection(COLLECTION).updateOne(
      { siteId },
      { $set: { internationalOption: normalized, updatedAt } },
    )
  }

  return { success: true, internationalOption: normalized }
}

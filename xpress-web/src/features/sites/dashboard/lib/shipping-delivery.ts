import { addDays, format, startOfDay } from 'date-fns'
import { enIN } from 'date-fns/locale'
import type {
  DispatchSettings,
  StoreAddressRecord,
} from '@/features/sites/api/delivery-settings.schemas'

export type ConditionalRateEntry = {
  isBaseFare?: boolean
  withinDistrict: string
  withinState: string
  outOfState: string
  lowerRangeGrams?: number
  upperRangeGrams?: number
}

export type ConditionalRateEntryPayload = {
  isBaseFare?: boolean
  isLastItem?: boolean
  withinDistrict: number
  withinState: number
  outOfState: number
  lowerRangeGrams?: number
  upperRangeGrams?: number
}

export type StoreAddress = StoreAddressRecord

export type StoreAddressFormValues = {
  name: string
  phone: string
  fullAddress: string
  city: string
  pincode: string
}

export type DeliveryTab = 'domestic' | 'international'

export type ExpectedDeliveryOptionKey =
  | 'within_day'
  | 'next_business_day'
  | '2_business_days'
  | 'custom'

export type { DispatchSettings }

export const DESCRIPTION_MAX_LENGTH = 65

export const EMPTY_STORE_ADDRESS_FORM: StoreAddressFormValues = {
  name: '',
  phone: '',
  fullAddress: '',
  city: '',
  pincode: '',
}

export const EMPTY_DISPATCH_SETTINGS: DispatchSettings = {
  dispatchDays: [],
  dispatchTime: [],
  timerBeforeInHours: '',
}

export const GRAM_SCALE = [
  0,
  500,
  ...Array.from({ length: 10 }, (_, i) => (i + 1) * 1000),
  15000,
  20000,
  25000,
  30000,
  ...Array.from({ length: 17 }, (_, i) => 40000 + i * 10000),
]

export const EXPECTED_DELIVERY_OPTIONS: {
  key: ExpectedDeliveryOptionKey
  label: string
}[] = [
  { key: 'within_day', label: 'Within same day' },
  { key: 'next_business_day', label: 'Next day' },
  { key: '2_business_days', label: '2 days' },
  { key: 'custom', label: 'Custom' },
]

export const DISPATCH_DAY_CHIPS: { value: string; label: string }[] = [
  { value: 'sunday', label: 'Sun' },
  { value: 'monday', label: 'Mon' },
  { value: 'tuesday', label: 'Tue' },
  { value: 'wednesday', label: 'Wed' },
  { value: 'thursday', label: 'Thu' },
  { value: 'friday', label: 'Fri' },
  { value: 'saturday', label: 'Sat' },
]

const DISPATCH_WEEK_ORDER = DISPATCH_DAY_CHIPS.map((d) => d.value)

export function getEndOptionsForStart(startGrams: number, limit = 10): number[] {
  const idx = GRAM_SCALE.indexOf(startGrams)
  if (idx < 0) return [startGrams + 500]
  return GRAM_SCALE.slice(idx + 1, idx + 1 + limit).filter((v) => v > startGrams)
}

export function formatRangeLabel(grams: number): string {
  if (grams >= 1000) return `${grams / 1000} kg`
  return `${grams} gm`
}

export function formatInr(value: number, currencySymbol: string): string {
  return `${currencySymbol}${Number(value).toFixed(2)}`
}

export function formatExpectedDeliveryDaysPreview(days: number): string {
  if (days === 0) return 'Within same day'
  if (days === 1) return 'Next day'
  if (days === 2) return '2 days'
  return `${days} days`
}

export function daysToExpectedOption(days: number): ExpectedDeliveryOptionKey {
  if (days === 0) return 'within_day'
  if (days === 1) return 'next_business_day'
  if (days === 2) return '2_business_days'
  return 'custom'
}

export function expectedOptionToDays(
  option: ExpectedDeliveryOptionKey,
  customInput: string,
): number {
  switch (option) {
    case 'within_day':
      return 0
    case 'next_business_day':
      return 1
    case '2_business_days':
      return 2
    case 'custom': {
      const n = Number.parseInt(customInput.trim(), 10)
      return Number.isNaN(n) || n < 0 ? 0 : n
    }
  }
}

export function formatExpectedDeliveryDate(days: number): string {
  if (days === 0) return 'Today'
  return format(addDays(startOfDay(new Date()), days), 'EEE, d MMM', { locale: enIN })
}

export function toggleDispatchDay(days: string[], day: string): string[] {
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day]
  return DISPATCH_WEEK_ORDER.filter((d) => next.includes(d))
}

export function rateRangeLabel(rate: ConditionalRateEntryPayload): string {
  if (rate.isBaseFare) return 'Base Fare'
  if (rate.isLastItem) return `${formatRangeLabel(rate.lowerRangeGrams ?? 0)} and above`
  return `${formatRangeLabel(rate.lowerRangeGrams ?? 0)} – ${formatRangeLabel(rate.upperRangeGrams ?? 0)}`
}

export function toPayloadRate(
  entry: ConditionalRateEntry,
  isIndia: boolean,
): ConditionalRateEntryPayload {
  const withinDistrict = Number(entry.withinDistrict) || 0
  return {
    ...entry,
    withinDistrict,
    withinState: isIndia ? Number(entry.withinState) || 0 : 0,
    outOfState: isIndia ? Number(entry.outOfState) || 0 : 0,
  }
}

export function fromPayloadRate(entry: ConditionalRateEntryPayload): ConditionalRateEntry {
  return {
    ...entry,
    withinDistrict: entry.withinDistrict != null ? String(entry.withinDistrict) : '',
    withinState: entry.withinState != null ? String(entry.withinState) : '',
    outOfState: entry.outOfState != null ? String(entry.outOfState) : '',
  }
}

export function initialBaseFare(): ConditionalRateEntry {
  return { isBaseFare: true, withinDistrict: '', withinState: '', outOfState: '' }
}

export function feeCardTitle(entry: ConditionalRateEntry, index: number): string {
  if (index === 0 || entry.isBaseFare) return 'Base Fare'
  if (entry.upperRangeGrams === undefined) {
    return `${formatRangeLabel(entry.lowerRangeGrams ?? 0)} and above`
  }
  return `${formatRangeLabel(entry.lowerRangeGrams ?? 0)} – ${formatRangeLabel(entry.upperRangeGrams)}`
}

export function storeAddressToFormValues(
  address: StoreAddress | null | undefined,
): StoreAddressFormValues {
  if (!address) return { ...EMPTY_STORE_ADDRESS_FORM }
  return {
    name: address.name ?? '',
    phone: address.phone ?? '',
    fullAddress: address.fullAddress ?? '',
    city: address.city ?? '',
    pincode: address.pincode ?? '',
  }
}

export function getStoreAddressFieldError(
  field: keyof StoreAddressFormValues,
  value: string,
  isIndia: boolean,
): string | null {
  const trimmed = value.trim()
  switch (field) {
    case 'name':
      return trimmed ? null : 'Contact name is required'
    case 'phone':
      if (isIndia) {
        return /^[6-9]\d{9}$/.test(trimmed)
          ? null
          : 'Enter a valid 10-digit mobile number'
      }
      return /^\d{7,15}$/.test(trimmed) ? null : 'Enter a valid phone number'
    case 'fullAddress':
      return trimmed ? null : 'Address is required'
    case 'city':
      return trimmed ? null : 'City is required'
    case 'pincode':
      if (isIndia) {
        return /^\d{6}$/.test(trimmed) ? null : 'Enter a valid 6-digit pincode'
      }
      return /^[A-Za-z0-9][A-Za-z0-9\s-]{1,11}$/.test(trimmed)
        ? null
        : 'Enter a valid postal / ZIP code'
  }
}

export function isStoreAddressFormValid(
  values: StoreAddressFormValues,
  isIndia: boolean,
): boolean {
  return (Object.keys(values) as (keyof StoreAddressFormValues)[]).every(
    (field) => getStoreAddressFieldError(field, values[field], isIndia) == null,
  )
}

import type { LucideIcon } from 'lucide-react'
import {
  CarIcon,
  FileTextIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import type { TradePolicies } from '@/features/sites/api/trade-policies.schemas'
import {
  MAX_RETURN_DAYS,
  MAX_WARRANTY_DAYS,
  WARRANTY_NOTE_MAX_LENGTH,
  WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT,
  WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT,
} from '@/features/sites/api/trade-policies.schemas'

export type WarrantyUnit = 'days' | 'years'

export const DAYS_PER_YEAR = 365
export const MAX_WARRANTY_YEARS = 10

export type TradePoliciesDraft = {
  returnEnabled: boolean
  returnDays: string
  warrantyEnabled: boolean
  warrantyInput: string
  warrantyUnit: WarrantyUnit
  warrantyNote: string
  allowOrderCancellation: boolean
  requireMerchantApprovalForUnconfirmed: boolean
  disableProductReview: boolean
  disablePublicReviewSubmissions: boolean
  requireManualApprovalForPublicReviewSubmissions: boolean
  hideReviewDate: boolean
  whatsappEnquiryEnabled: boolean
  whatsappEnquiryButtonLabel: string
  whatsappEnquiryMessagePrefix: string
  disableCartGlobally: boolean
  disablePriceGlobally: boolean
}

export type PolicyDocumentId = 'privacy' | 'terms' | 'refund' | 'shipping'

export type PolicyDocumentItem = {
  id: PolicyDocumentId
  title: string
  description: string
  icon: LucideIcon
}

export const POLICY_DOCUMENT_ITEMS: PolicyDocumentItem[] = [
  {
    id: 'privacy',
    title: 'Privacy Policy',
    description: 'Manage how customer data is collected and used',
    icon: ShieldCheckIcon,
  },
  {
    id: 'terms',
    title: 'Terms & Conditions',
    description: 'Set the terms for using your store',
    icon: FileTextIcon,
  },
  {
    id: 'refund',
    title: 'Refund & Cancellation Policy',
    description: 'Define your refund and cancellation rules',
    icon: RefreshCwIcon,
  },
  {
    id: 'shipping',
    title: 'Shipping & Delivery Policy',
    description: 'Outline your shipping and delivery terms',
    icon: CarIcon,
  },
]

export function daysToWarrantyDisplay(days: number): { value: string; unit: WarrantyUnit } {
  const n = Number(days) || 0
  if (n > 0 && n % DAYS_PER_YEAR === 0) {
    return { value: String(n / DAYS_PER_YEAR), unit: 'years' }
  }
  return { value: n > 0 ? String(n) : '', unit: 'days' }
}

export function warrantyDisplayToDays(value: string, unit: WarrantyUnit): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isInteger(n) || n < 1) return null

  if (unit === 'years') {
    if (n > MAX_WARRANTY_YEARS) return null
    return n * DAYS_PER_YEAR
  }

  if (n > MAX_WARRANTY_DAYS) return null
  return n
}

export function convertWarrantyDisplayValue(
  value: string,
  fromUnit: WarrantyUnit,
  toUnit: WarrantyUnit,
): string {
  if (fromUnit === toUnit) return value
  const days = warrantyDisplayToDays(value, fromUnit)
  if (days === null) return ''
  if (toUnit === 'years') {
    return String(Math.round(days / DAYS_PER_YEAR) || 1)
  }
  return String(days)
}

export function formatWarrantyPeriodShort(days: number): string {
  const n = Number(days) || 0
  if (n <= 0) return ''
  if (n % DAYS_PER_YEAR === 0 && n >= DAYS_PER_YEAR) {
    const years = n / DAYS_PER_YEAR
    return years === 1 ? '1 year' : `${years} years`
  }
  return `${n} days`
}

export function warrantyPeriodDescription(unit: WarrantyUnit): string {
  return unit === 'years'
    ? `Number of years the warranty is valid (1–${MAX_WARRANTY_YEARS})`
    : `Number of days the warranty is valid (1–${MAX_WARRANTY_DAYS})`
}

export const fromTradePoliciesApi = (settings: TradePolicies): TradePoliciesDraft => {
  const warrantyDisplay = daysToWarrantyDisplay(settings.warrantyDays)

  return {
    returnEnabled: settings.returnEnabled,
    returnDays: settings.returnEnabled ? String(settings.returnDays) : '',
    warrantyEnabled: settings.warrantyEnabled,
    warrantyInput: settings.warrantyEnabled ? warrantyDisplay.value : '',
    warrantyUnit: settings.warrantyEnabled ? warrantyDisplay.unit : 'days',
    warrantyNote: settings.warrantyEnabled ? settings.warrantyNote : '',
    allowOrderCancellation: settings.allowOrderCancellation,
    requireMerchantApprovalForUnconfirmed: settings.requireMerchantApprovalForUnconfirmed,
    disableProductReview: settings.disableProductReview,
    disablePublicReviewSubmissions: settings.disablePublicReviewSubmissions,
    requireManualApprovalForPublicReviewSubmissions:
      settings.requireManualApprovalForPublicReviewSubmissions,
    hideReviewDate: settings.hideReviewDate,
    whatsappEnquiryEnabled: settings.whatsappEnquiryEnabled,
    whatsappEnquiryButtonLabel: settings.whatsappEnquiryButtonLabel,
    whatsappEnquiryMessagePrefix: settings.whatsappEnquiryMessagePrefix,
    disableCartGlobally: settings.disableCartGlobally,
    disablePriceGlobally: settings.disablePriceGlobally,
  }
}

export const toTradePoliciesApi = (draft: TradePoliciesDraft): TradePolicies => ({
  warrantyEnabled: draft.warrantyEnabled,
  warrantyDays: draft.warrantyEnabled
    ? warrantyDisplayToDays(draft.warrantyInput, draft.warrantyUnit) ?? 365
    : 365,
  warrantyNote: draft.warrantyEnabled
    ? draft.warrantyNote.trim().slice(0, WARRANTY_NOTE_MAX_LENGTH)
    : '',
  returnEnabled: draft.returnEnabled,
  returnDays: draft.returnEnabled ? parseInt(draft.returnDays, 10) : 30,
  allowOrderCancellation: draft.allowOrderCancellation,
  requireMerchantApprovalForUnconfirmed: draft.allowOrderCancellation
    ? draft.requireMerchantApprovalForUnconfirmed
    : false,
  disableProductReview: draft.disableProductReview,
  disablePublicReviewSubmissions: draft.disableProductReview
    ? false
    : draft.disablePublicReviewSubmissions,
  requireManualApprovalForPublicReviewSubmissions:
    draft.disableProductReview || draft.disablePublicReviewSubmissions
      ? false
      : draft.requireManualApprovalForPublicReviewSubmissions,
  hideReviewDate: draft.hideReviewDate,
  whatsappEnquiryEnabled: draft.whatsappEnquiryEnabled,
  whatsappEnquiryButtonLabel:
    draft.whatsappEnquiryButtonLabel.trim() || WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT,
  whatsappEnquiryMessagePrefix:
    draft.whatsappEnquiryMessagePrefix.trim() || WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT,
  disableCartGlobally: draft.disableCartGlobally,
  disablePriceGlobally: draft.disableCartGlobally ? draft.disablePriceGlobally : false,
})

export const getTradePoliciesSummary = (draft: TradePoliciesDraft) => {
  const warrantyDays = draft.warrantyEnabled
    ? warrantyDisplayToDays(draft.warrantyInput, draft.warrantyUnit)
    : null

  const returnsItem = draft.returnEnabled
    ? `Returns: ${draft.returnDays.trim() || '30'} days`
    : 'Returns: off'

  const warrantyItem = draft.warrantyEnabled
    ? warrantyDays
      ? `Warranty: ${formatWarrantyPeriodShort(warrantyDays)}`
      : 'Warranty: enter a period'
    : 'Warranty: off'

  const enquiryItem = draft.whatsappEnquiryEnabled
    ? 'WhatsApp enquiry: on'
    : 'WhatsApp enquiry: off'

  const cartItem = draft.disableCartGlobally
    ? draft.disablePriceGlobally
      ? 'Cart: disabled, prices hidden'
      : 'Cart: disabled'
    : 'Cart: enabled'

  return {
    title: 'Policy Configuration',
    items: [returnsItem, warrantyItem, enquiryItem, cartItem],
    meta: 'These settings apply across your storefront' as string | null,
  }
}

export const validateTradePoliciesDraft = (draft: TradePoliciesDraft): string | null => {
  if (draft.disableCartGlobally && !draft.whatsappEnquiryEnabled) {
    return 'Since Cart is disabled, WhatsApp Enquiry must remain enabled so customers can still enquire.'
  }

  if (draft.warrantyEnabled) {
    const days = warrantyDisplayToDays(draft.warrantyInput, draft.warrantyUnit)
    if (days === null) {
      return draft.warrantyUnit === 'years'
        ? `Warranty period must be between 1 and ${MAX_WARRANTY_YEARS} years.`
        : `Warranty period must be between 1 and ${MAX_WARRANTY_DAYS} days.`
    }
  }

  if (draft.returnEnabled) {
    const days = parseInt(draft.returnDays, 10)
    if (!Number.isInteger(days) || days < 1 || days > MAX_RETURN_DAYS) {
      return `Return window must be a number between 1 and ${MAX_RETURN_DAYS}.`
    }
  }

  return null
}

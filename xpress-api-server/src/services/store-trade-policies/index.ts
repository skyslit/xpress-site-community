import { getDb } from '../../db'
import {
  DEFAULT_TRADE_POLICIES,
  WARRANTY_NOTE_MAX_LENGTH,
  WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT,
  WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT,
  type TradePolicies,
} from './schemas'

const STORE_SETTINGS_COLLECTION = 'store-settings'
const PRODUCTS_COLLECTION = 'products'

function normalizeTradePolicies(raw: unknown): TradePolicies {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_TRADE_POLICIES }
  }

  const settings = raw as Record<string, unknown>
  const disableCartGlobally = Boolean(settings.disableCartGlobally)

  return {
    warrantyEnabled: Boolean(settings.warrantyEnabled),
    warrantyDays:
      typeof settings.warrantyDays === 'number' && Number.isFinite(settings.warrantyDays)
        ? settings.warrantyDays
        : DEFAULT_TRADE_POLICIES.warrantyDays,
    warrantyNote: typeof settings.warrantyNote === 'string' ? settings.warrantyNote : '',
    returnEnabled: Boolean(settings.returnEnabled),
    returnDays:
      typeof settings.returnDays === 'number' && Number.isFinite(settings.returnDays)
        ? settings.returnDays
        : DEFAULT_TRADE_POLICIES.returnDays,
    allowOrderCancellation: Boolean(settings.allowOrderCancellation),
    requireMerchantApprovalForUnconfirmed: Boolean(
      settings.requireMerchantApprovalForUnconfirmed,
    ),
    disableProductReview: Boolean(settings.disableProductReview),
    disablePublicReviewSubmissions: Boolean(settings.disablePublicReviewSubmissions),
    requireManualApprovalForPublicReviewSubmissions: Boolean(
      settings.requireManualApprovalForPublicReviewSubmissions,
    ),
    hideReviewDate: Boolean(settings.hideReviewDate),
    whatsappEnquiryEnabled: Boolean(settings.whatsappEnquiryEnabled),
    whatsappEnquiryButtonLabel:
      typeof settings.whatsappEnquiryButtonLabel === 'string' &&
      settings.whatsappEnquiryButtonLabel.trim()
        ? settings.whatsappEnquiryButtonLabel
        : WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT,
    whatsappEnquiryMessagePrefix:
      typeof settings.whatsappEnquiryMessagePrefix === 'string' &&
      settings.whatsappEnquiryMessagePrefix.trim()
        ? settings.whatsappEnquiryMessagePrefix
        : WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT,
    disableCartGlobally,
    disablePriceGlobally: disableCartGlobally
      ? Boolean(settings.disablePriceGlobally)
      : false,
  }
}

function prepareTradePoliciesForPersist(policies: TradePolicies): TradePolicies {
  return {
    warrantyEnabled: policies.warrantyEnabled,
    warrantyDays: policies.warrantyEnabled ? policies.warrantyDays : 365,
    warrantyNote: policies.warrantyEnabled
      ? policies.warrantyNote.trim().slice(0, WARRANTY_NOTE_MAX_LENGTH)
      : '',
    returnEnabled: policies.returnEnabled,
    returnDays: policies.returnEnabled ? policies.returnDays : 30,
    allowOrderCancellation: policies.allowOrderCancellation,
    requireMerchantApprovalForUnconfirmed: policies.allowOrderCancellation
      ? policies.requireMerchantApprovalForUnconfirmed
      : false,
    disableProductReview: policies.disableProductReview,
    disablePublicReviewSubmissions: policies.disableProductReview
      ? false
      : policies.disablePublicReviewSubmissions,
    requireManualApprovalForPublicReviewSubmissions:
      policies.disableProductReview || policies.disablePublicReviewSubmissions
        ? false
        : policies.requireManualApprovalForPublicReviewSubmissions,
    hideReviewDate: policies.hideReviewDate,
    whatsappEnquiryEnabled: policies.whatsappEnquiryEnabled,
    whatsappEnquiryButtonLabel:
      policies.whatsappEnquiryButtonLabel.trim() || WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT,
    whatsappEnquiryMessagePrefix:
      policies.whatsappEnquiryMessagePrefix.trim() || WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT,
    disableCartGlobally: policies.disableCartGlobally,
    disablePriceGlobally: policies.disableCartGlobally
      ? policies.disablePriceGlobally
      : false,
  }
}

async function syncHideProductPriceGlobally(
  siteId: string,
  disablePriceGlobally: boolean,
): Promise<void> {
  const productsCollection = getDb().collection(PRODUCTS_COLLECTION)

  if (disablePriceGlobally) {
    await productsCollection.updateMany(
      { siteId, hideProductPriceGlobally: { $ne: true } },
      { $set: { hideProductPriceGlobally: true } },
    )
    return
  }

  await productsCollection.updateMany(
    { siteId, hideProductPriceGlobally: true },
    { $set: { hideProductPriceGlobally: false } },
  )
}

export async function getTradePolicies(siteId: string): Promise<TradePolicies> {
  const storeSettings = await getDb()
    .collection(STORE_SETTINGS_COLLECTION)
    .findOne({ siteId }, { projection: { tradePolicies: 1, _id: 0 } })

  if (!storeSettings?.tradePolicies) {
    return { ...DEFAULT_TRADE_POLICIES }
  }

  return normalizeTradePolicies(storeSettings.tradePolicies)
}

export async function putTradePolicies(
  siteId: string,
  tradePolicies: TradePolicies,
): Promise<{ tradePolicies: TradePolicies; modifiedCount: number }> {
  const normalizedPolicies = prepareTradePoliciesForPersist(tradePolicies)

  const result = await getDb().collection(STORE_SETTINGS_COLLECTION).updateOne(
    { siteId },
    {
      $set: {
        siteId,
        tradePolicies: normalizedPolicies,
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  )

  await syncHideProductPriceGlobally(siteId, normalizedPolicies.disablePriceGlobally)

  return {
    tradePolicies: normalizedPolicies,
    modifiedCount: result.modifiedCount,
  }
}

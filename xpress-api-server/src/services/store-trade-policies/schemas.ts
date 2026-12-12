import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT = 'Enquire via Whatsapp'
export const WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT =
  'Hello, I would like to know more about this product:'

export const MAX_WARRANTY_DAYS = 3650
export const MAX_RETURN_DAYS = 999
export const WARRANTY_NOTE_MAX_LENGTH = 500

export const tradePoliciesSchema = z
  .object({
    warrantyEnabled: z.boolean(),
    warrantyDays: z.number(),
    warrantyNote: z.string(),
    returnEnabled: z.boolean(),
    returnDays: z.number(),
    allowOrderCancellation: z.boolean(),
    requireMerchantApprovalForUnconfirmed: z.boolean(),
    disableProductReview: z.boolean(),
    disablePublicReviewSubmissions: z.boolean(),
    requireManualApprovalForPublicReviewSubmissions: z.boolean(),
    hideReviewDate: z.boolean(),
    whatsappEnquiryEnabled: z.boolean(),
    whatsappEnquiryButtonLabel: z.string(),
    whatsappEnquiryMessagePrefix: z.string(),
    disableCartGlobally: z.boolean(),
    disablePriceGlobally: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.disableCartGlobally && !data.whatsappEnquiryEnabled) {
      ctx.addIssue({
        code: 'custom',
        path: ['whatsappEnquiryEnabled'],
        message:
          'WhatsApp Enquiry must remain enabled when Cart is disabled so customers can still enquire or order.',
      })
    }

    if (data.warrantyEnabled) {
      if (
        !Number.isInteger(data.warrantyDays) ||
        data.warrantyDays < 1 ||
        data.warrantyDays > MAX_WARRANTY_DAYS
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['warrantyDays'],
          message: `Invalid warranty days (must be between 1-${MAX_WARRANTY_DAYS})`,
        })
      }

      if (data.warrantyNote.trim().length > WARRANTY_NOTE_MAX_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['warrantyNote'],
          message: `Warranty note must be ${WARRANTY_NOTE_MAX_LENGTH} characters or less`,
        })
      }
    }

    if (data.returnEnabled) {
      if (
        !Number.isInteger(data.returnDays) ||
        data.returnDays < 1 ||
        data.returnDays > MAX_RETURN_DAYS
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['returnDays'],
          message: `Invalid return days (must be between 1-${MAX_RETURN_DAYS})`,
        })
      }
    }

    if (data.whatsappEnquiryEnabled) {
      if (!data.whatsappEnquiryButtonLabel.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['whatsappEnquiryButtonLabel'],
          message: 'WhatsApp enquiry button label is required',
        })
      }

      if (!data.whatsappEnquiryMessagePrefix.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['whatsappEnquiryMessagePrefix'],
          message: 'WhatsApp enquiry message prefix is required',
        })
      }
    }
  })

export const putTradePoliciesBodySchema = z.object({
  tradePolicies: tradePoliciesSchema,
})

export type TradePolicies = z.infer<typeof tradePoliciesSchema>

export const DEFAULT_TRADE_POLICIES: TradePolicies = {
  warrantyEnabled: false,
  warrantyDays: 365,
  warrantyNote: '',
  returnEnabled: false,
  returnDays: 30,
  allowOrderCancellation: false,
  requireMerchantApprovalForUnconfirmed: false,
  disableProductReview: false,
  disablePublicReviewSubmissions: false,
  requireManualApprovalForPublicReviewSubmissions: false,
  hideReviewDate: false,
  whatsappEnquiryEnabled: false,
  whatsappEnquiryButtonLabel: WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT,
  whatsappEnquiryMessagePrefix: WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT,
  disableCartGlobally: false,
  disablePriceGlobally: false,
}

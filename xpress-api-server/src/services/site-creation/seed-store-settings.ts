import { getDb } from '../../db'
import { POLICY_TEMPLATES } from '../store-policy-documents/templates'
import {
  DEFAULT_AUTO_REPLY_COMMENTS,
  DEFAULT_AUTO_REPLY_DMS,
} from './social-auto-reply-defaults'
import { seedDeliverySettings } from './seed-delivery-settings'
import type { BuiltStoreAddress } from './types'
import { getCountryByCode, scaleSeedMoney } from './countries'

const COLLECTION = 'store-settings'

export async function seedStoreSettings(
  siteId: string,
  storeAddress?: BuiltStoreAddress,
): Promise<void> {
  const country = getCountryByCode(storeAddress?.countryCode)

  await getDb()
    .collection(COLLECTION)
    .updateOne(
      { siteId },
      {
        $set: {
          countryData: {
            countryName: country.countryName,
            countryCode: country.countryCode,
            dialCode: country.dialCode,
            currencySymbol: country.currencySymbol,
            currencyIso: country.currencyIso,
            currencyLabel: country.currencyLabel,
          },
          paymentMethods: [
            {
              id: 'cod',
              name: 'Cash on Delivery',
              description: 'Collect payment when order is delivered',
              isEnabled: true,
              isConnected: true,
              icon: 'cash-outline',
            },
            {
              id: 'upi',
              name: 'Pay directly via UPI',
              description:
                'Send payment directly to our UPI ID. Order will be shipped after confirmation.',
              isEnabled: false,
              isConnected: false,
              icon: 'phone-portrait-outline',
            },
            {
              id: 'razorpay',
              name: 'Razorpay',
              description: 'Accept online payments via UPI, cards & net banking',
              isEnabled: false,
              isConnected: false,
              icon: 'card-outline',
              features: ['UPI', 'Credit Card', 'Net Banking'],
            },
          ],
          updatedAt: new Date(),
          deliverySettings: {
            deliveryFee: scaleSeedMoney(75, country),
            freeDeliveryEnabled: true,
            minOrderValue: scaleSeedMoney(500, country),
          },
          taxSettings: {
            gstEnabled: false,
            gstNumber: '',
            selectedState: '',
            defaultGstRate: country.tax.rate,
            defaultHsnSac: '',
            taxInclusive: false,
          },
          tradePolicies: {
            warrantyEnabled: false,
            warrantyDays: 0,
            returnEnabled: true,
            returnDays: 7,
            allowOrderCancellation: true,
            requireMerchantApprovalForUnconfirmed: false,
            disableProductReview: false,
            disablePublicReviewSubmissions: false,
            requireManualApprovalForPublicReviewSubmissions: false,
            whatsappEnquiryEnabled: false,
            whatsappEnquiryButtonLabel: 'Enquire via Whatsapp',
            whatsappEnquiryMessagePrefix:
              'Hello, I would like to know more about this product:',
            disableCartGlobally: false,
            disablePriceGlobally: false,
          },
          policyDocuments: {
            privacy: {
              content: POLICY_TEMPLATES.privacy,
              isEnabled: true,
            },
            terms: {
              content: POLICY_TEMPLATES.terms,
              isEnabled: true,
            },
            refund: {
              content: POLICY_TEMPLATES.refund,
              isEnabled: true,
            },
            shipping: {
              content: POLICY_TEMPLATES.shipping,
              isEnabled: true,
            },
          },
          socialSettings: {
            autoReplyDms: DEFAULT_AUTO_REPLY_DMS,
            autoReplyComments: DEFAULT_AUTO_REPLY_COMMENTS,
          },
        },
      },
      { upsert: true },
    )

  await seedDeliverySettings(siteId, storeAddress)
}

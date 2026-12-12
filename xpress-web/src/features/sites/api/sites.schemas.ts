import { z } from 'zod'

export const BUSINESS_CATEGORIES = [
  'clothing-footwear',
  'womens-boutique',
  'jewellery',
  'skincare',
  'home-decor',
  'furniture',
  'perfume',
  'fitness',
  'other',
] as const

export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number]

export const HOW_HEARD_ABOUT_US = [
  'google-search',
  'instagram',
  'facebook',
  'youtube',
  'whatsapp',
  'friend-referral',
  'app-store',
  'other',
] as const

export type HowHeardAboutUs = (typeof HOW_HEARD_ABOUT_US)[number]

export const storeAddressSchema = z.object({
  name: z.string().trim().min(1, 'Contact name is required'),
  phone: z.string().trim().min(1, 'Phone number is required'),
  fullAddress: z.string().trim().min(1, 'Address is required'),
  city: z.string().trim().min(1, 'City is required'),
  pincode: z.string().trim().min(1, 'Pincode is required'),
  countryCode: z.string().trim().min(2, 'Country is required'),
})

export const createStorePayloadSchema = z.object({
  companyName: z.string().trim().min(1, 'Business name is required'),
  businessCategory: z.enum(BUSINESS_CATEGORIES, {
    message: 'Select a business category',
  }),
  platform: z.string().nullable().optional(),
  deviceModel: z.string().nullable().optional(),
  storeAddress: storeAddressSchema,
  howHeardAboutUs: z.enum(HOW_HEARD_ABOUT_US).optional(),
  howHeardAboutUsDetail: z.string().trim().max(200).optional(),
})

export type CreateStorePayload = z.infer<typeof createStorePayloadSchema>

export const businessNameFormSchema = z.object({
  companyName: z.string().trim().min(1, 'Business name is required'),
})

export const storeAddressFormSchema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required'),
    lastName: z.string().trim().min(1, 'Last name is required'),
    phone: z.string().trim().min(1, 'Phone number is required'),
    fullAddress: z.string().trim().min(1, 'Address is required'),
    city: z.string().trim().min(1, 'City is required'),
    pincode: z.string().trim().min(1, 'Pincode is required'),
    countryCode: z.string().trim().min(2, 'Country is required'),
  })
  .superRefine((data, ctx) => {
    const isIndia = data.countryCode.trim().toUpperCase() === 'IN'
    if (isIndia) {
      if (!/^[6-9]\d{9}$/.test(data.phone)) {
        ctx.addIssue({
          code: 'custom',
          path: ['phone'],
          message: 'Enter a valid 10-digit mobile number',
        })
      }
      if (!/^\d{6}$/.test(data.pincode)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pincode'],
          message: 'Enter a valid 6-digit pincode',
        })
      }
      return
    }

    if (!/^\d{7,15}$/.test(data.phone)) {
      ctx.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'Enter a valid phone number',
      })
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9\s-]{1,11}$/.test(data.pincode)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pincode'],
        message: 'Enter a valid postal / ZIP code',
      })
    }
  })

export type BusinessNameFormValues = z.infer<typeof businessNameFormSchema>
export type StoreAddressFormValues = z.infer<typeof storeAddressFormSchema>

/** GET /sites/v1/check-can-create */
export const checkCanCreateResponseSchema = z.discriminatedUnion('canCreateSite', [
  z.object({ canCreateSite: z.literal(true) }),
  z.object({
    canCreateSite: z.literal(false),
    reason: z.enum(['owned_limit', 'not_allowed']),
  }),
])

/** POST /sites/v1/store */
export const createdSiteResponseSchema = z.object({
  _id: z.string(),
  slug: z.string(),
})

export type CreatedSite = z.infer<typeof createdSiteResponseSchema>

/** Hardcoded soft-delete reasons (must match API). */
export const SITE_DELETE_REASONS = [
  { key: 'too_expensive', label: 'Too expensive', requiresCustomText: false },
  { key: 'not_using', label: 'Not using anymore', requiresCustomText: false },
  {
    key: 'switching_platform',
    label: 'Switching platform',
    requiresCustomText: false,
  },
  { key: 'business_closed', label: 'Business closed', requiresCustomText: false },
  {
    key: 'missing_features',
    label: 'Missing features I need',
    requiresCustomText: false,
  },
  { key: 'other', label: 'Other', requiresCustomText: true },
] as const

type SiteDeleteReasonKey = (typeof SITE_DELETE_REASONS)[number]['key']

const siteDeleteReasonKeys = SITE_DELETE_REASONS.map((reason) => reason.key) as [
  SiteDeleteReasonKey,
  ...SiteDeleteReasonKey[],
]

/** POST /sites/v1/soft-delete?siteId= */
export const deleteSiteResponseSchema = z.object({
  message: z.string(),
})

export const deleteSiteBodySchema = z
  .object({
    reason: z.enum(siteDeleteReasonKeys, { message: 'Select a reason' }),
    customReason: z
      .string()
      .trim()
      .max(500, 'Reason must be 500 characters or less')
      .optional(),
  })
  .superRefine((data, ctx) => {
    const reason = SITE_DELETE_REASONS.find((item) => item.key === data.reason)
    if (!reason?.requiresCustomText) return
    if ((data.customReason ?? '').trim().length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['customReason'],
        message: 'Please provide a reason (at least 3 characters)',
      })
    }
  })

export type DeleteSiteBody = z.infer<typeof deleteSiteBodySchema>

import { z } from 'zod'
import { OTP_LENGTH } from '@/config/constants'

/**
 * These mirror the server's Zod schemas in
 * xpress-api-server/src/routes/auth/v1.ts and routes/auth/account.ts,
 * which remain the source of truth.
 * They are duplicated rather than shared so the web app carries no coupling to
 * the API package; if the two drift, the response schemas below fail loudly.
 */

/** Server: z.string().email(). The regex matches the Expo client for identical UX. */
export const emailFormSchema = z.object({
  email: z
    .string()
    .trim()
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address'),
})

/** Server: z.string().min(6).max(6). */
export const otpFormSchema = z.object({
  otp: z.string().length(OTP_LENGTH, 'Please enter a valid 6-digit OTP'),
})

export type EmailFormValues = z.infer<typeof emailFormSchema>
export type OtpFormValues = z.infer<typeof otpFormSchema>

export const siteDomainSchema = z.object({
  domain: z.string(),
  type: z.string().optional(),
  verified: z.boolean().optional(),
})

export type SiteDomain = z.infer<typeof siteDomainSchema>

/** POST /auth/v1/login/generate-otp-v2 */
export const generateOtpResponseSchema = z.object({
  message: z.string(),
  email: z.string(),
  emailSent: z.boolean(),
  /** The 15-minute challenge JWT that must be replayed on verify. */
  hashedOTP: z.string(),
})

/**
 * POST /auth/v1/login/verify-otp-v2
 * Unknown user fields are tolerated: the server adds feature flags over time and
 * a new one should never break login.
 */
export const verifyOtpResponseSchema = z.object({
  message: z.string(),
  user: z.object({
    _id: z.string(),
    email: z.string(),
    roles: z.array(z.string()).default([]),
    hasOnboarded: z.boolean().optional(),
    isVerified: z.boolean().optional(),
    directSeller: z.boolean().optional(),
    defaultSite: z.string().nullable().optional(),
    socialFeatureEnabled: z.boolean().optional(),
    metaCommerceFeatureEnabled: z.boolean().optional(),
  }),
  token: z.string(),
  refreshToken: z.string(),
})

/** GET /auth/v1/whoami */
export const whoamiResponseSchema = z.object({
  email: z.string(),
  userId: z.string(),
  firstName: z.string().nullable().default(null),
  lastName: z.string().nullable().default(null),
  roles: z.array(z.string()).default([]),
})

/** GET /auth/v1/sites */
export const sitesResponseSchema = z.object({
  sites: z
    .array(
      z.object({
        siteId: z.string(),
        name: z.string(),
        slug: z.string().nullish(),
        roles: z.array(z.string()),
        domains: z.array(siteDomainSchema).default([]),
        /** True for ecommerce/store sites; false for business websites. */
        ecommerceEnabled: z.boolean(),
        /** False until the post-create live celebration is dismissed. */
        siteLaunched: z.boolean(),
        /** True when the storefront is behind the temporarily-closed guard. */
        temporarilyClosed: z.boolean(),
        currencySymbol: z.string(),
        countryCode: z.string(),
        country: z.string(),
      }),
    )
    .default([]),
})

export const changeEmailPurposeSchema = z.enum(['current', 'new'])

/** POST /auth/v1/change-email/generate-otp */
export const generateChangeEmailOtpResponseSchema = z.object({
  message: z.string(),
  email: z.string(),
  emailSent: z.boolean(),
  hashedOTP: z.string(),
})

/** POST /auth/v1/change-email/verify-otp */
export const verifyChangeEmailOtpResponseSchema = z.object({
  success: z.literal(true),
  purpose: changeEmailPurposeSchema,
  email: z.string(),
  /** Issued after purpose=current; required for purpose=new generate/verify. */
  currentEmailProof: z.string().optional(),
})

/** POST /auth/v1/delete-request */
export const deleteRequestBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters'),
  email: z
    .string()
    .trim()
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address'),
  reason: z
    .string()
    .trim()
    .min(10, 'Please provide a more detailed reason (at least 10 characters)'),
})

export const deleteRequestResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),
})

export type GenerateOtpResponse = z.infer<typeof generateOtpResponseSchema>
export type VerifyOtpResponse = z.infer<typeof verifyOtpResponseSchema>
export type WhoamiResponse = z.infer<typeof whoamiResponseSchema>
export type SitesResponse = z.infer<typeof sitesResponseSchema>
export type ChangeEmailPurpose = z.infer<typeof changeEmailPurposeSchema>
export type GenerateChangeEmailOtpResponse = z.infer<
  typeof generateChangeEmailOtpResponseSchema
>
export type VerifyChangeEmailOtpResponse = z.infer<
  typeof verifyChangeEmailOtpResponseSchema
>
export type DeleteRequestBody = z.infer<typeof deleteRequestBodySchema>

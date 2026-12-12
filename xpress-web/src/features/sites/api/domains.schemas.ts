import { z } from 'zod'

export const domainVerifyResponseSchema = z.object({
  success: z.boolean(),
  verified: z.boolean(),
  results: z
    .array(
      z.object({
        domain: z.string(),
        isVerified: z.boolean(),
      }),
    )
    .optional(),
})

export const addDomainResponseSchema = z.object({
  success: z.boolean(),
  domain: z.string().optional(),
  message: z.string().optional(),
})

export const deleteDomainResponseSchema = z.object({
  success: z.boolean(),
  deletedCount: z.number().optional(),
})

export const updateSlugResponseSchema = z.object({
  success: z.boolean(),
  slug: z.string().optional(),
  domain: z.string().optional(),
  error: z.string().optional(),
})

export const domainRenewalItemSchema = z.object({
  domain: z.string(),
  expiresAt: z.string(),
  daysRemaining: z.number(),
  price: z.number().optional(),
})

export const domainRenewalAlertSchema = z.object({
  success: z.boolean(),
  needsRenewal: z.boolean(),
  domains: z.array(domainRenewalItemSchema),
})

export type DomainRenewalItem = z.infer<typeof domainRenewalItemSchema>

const purchasedDomainSchema = z.object({
  _id: z.string(),
  domain: z.string(),
  processStatus: z.string().optional(),
  data: z
    .object({
      Created: z.string().optional(),
      Expires: z.string().optional(),
    })
    .optional(),
})

export const purchasedDomainsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(purchasedDomainSchema),
})

export type PurchasedDomain = z.infer<typeof purchasedDomainSchema>

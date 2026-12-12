import { z } from 'zod'

export const entitlementSchema = z.object({
  key: z.string().trim().min(1),
  label: z.string().trim().min(1),
})

export const entitlementsResponseSchema = z.object({
  entitlements: z.array(entitlementSchema),
})

export type Entitlement = z.infer<typeof entitlementSchema>

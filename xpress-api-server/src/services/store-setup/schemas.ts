import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const storeSetupSchema = z.object({
  logo: z.boolean(),
  products: z.boolean(),
  websiteCustomized: z.boolean(),
  shared: z.boolean(),
})

export type StoreSetup = z.infer<typeof storeSetupSchema>

export const DEFAULT_STORE_SETUP: StoreSetup = {
  logo: false,
  products: false,
  websiteCustomized: false,
  shared: false,
}

/** PATCH body: only `true` values are accepted (one-way latches). */
export const patchStoreSetupBodySchema = z
  .object({
    logo: z.literal(true).optional(),
    products: z.literal(true).optional(),
    websiteCustomized: z.literal(true).optional(),
    shared: z.literal(true).optional(),
  })
  .refine(
    (body) =>
      body.logo === true ||
      body.products === true ||
      body.websiteCustomized === true ||
      body.shared === true,
    { message: 'At least one setup flag set to true is required' },
  )

export type PatchStoreSetupBody = z.infer<typeof patchStoreSetupBodySchema>

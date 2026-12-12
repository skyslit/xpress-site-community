import { z } from 'zod'

export const storeSetupSchema = z.object({
  logo: z.boolean(),
  products: z.boolean(),
  websiteCustomized: z.boolean(),
  shared: z.boolean(),
})

export type StoreSetup = z.infer<typeof storeSetupSchema>

export const storeSetupResponseSchema = z.object({
  storeSetup: storeSetupSchema,
})

export type StoreSetupFlag = keyof StoreSetup

export type PatchStoreSetupBody = Partial<Record<StoreSetupFlag, true>>

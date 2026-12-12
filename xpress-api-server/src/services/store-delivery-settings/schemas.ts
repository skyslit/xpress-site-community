import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const conditionalRateSchema = z.object({
  isBaseFare: z.boolean().optional(),
  isLastItem: z.boolean().optional(),
  withinDistrict: z.number(),
  withinState: z.number(),
  outOfState: z.number(),
  lowerRangeGrams: z.number().optional(),
  upperRangeGrams: z.number().optional(),
})

export const dispatchSettingsSchema = z.object({
  dispatchDays: z.array(z.string()).default([]),
  // Wire: ISO strings. Mongo storage: Date (normalized on write).
  dispatchTime: z.array(z.union([z.string(), z.date()])).default([]),
  timerBeforeInHours: z.string().default(''),
})

export const deliveryOptionSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, 'Title is required'),
  description: z.string().default(''),
  offerFreeDelivery: z.boolean(),
  minOrderValue: z.number().min(0),
  enabled: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  expectedDeliveryDays: z.number().min(0).optional(),
  hideExpectedDeliveryEta: z.boolean().optional(),
  dispatchSettings: dispatchSettingsSchema.optional(),
  conditionalRates: z.array(conditionalRateSchema).min(1, 'At least one rate is required'),
})

export const deliveryOptionsArraySchema = z.array(deliveryOptionSchema)

export const putDeliveryOptionsBodySchema = z.object({
  deliveryOptions: deliveryOptionsArraySchema,
})

export const storeAddressInputSchema = z.object({
  name: z.string().trim().min(1, 'name is required'),
  phone: z.string().trim().min(1, 'phone is required'),
  fullAddress: z.string().trim().min(1, 'fullAddress is required'),
  city: z.string().trim().min(1, 'city is required'),
  pincode: z.string().trim().min(1, 'pincode is required'),
})

export const internationalOptionSchema = z.object({
  internationalFee: z.number().min(0),
  expectedDeliveryDays: z.number().min(0).optional(),
  hideExpectedDeliveryEta: z.boolean().optional(),
  offerFreeDelivery: z.boolean().optional(),
  minOrderValue: z.number().min(0).optional(),
  disableInternationalDelivery: z.boolean().optional(),
})

export const putInternationalOptionBodySchema = z.object({
  internationalOption: internationalOptionSchema,
})

export const storeAddressSchema = z.object({
  name: z.string(),
  phone: z.string(),
  fullAddress: z.string(),
  city: z.string(),
  pincode: z.string(),
  state: z.string().optional(),
  district: z.string().optional(),
  country: z.string().optional(),
})

export type ConditionalRateRecord = z.infer<typeof conditionalRateSchema>
export type DispatchSettingsRecord = z.infer<typeof dispatchSettingsSchema>
export type DeliveryOptionRecord = z.infer<typeof deliveryOptionSchema>
export type InternationalOptionRecord = z.infer<typeof internationalOptionSchema>
export type StoreAddressRecord = z.infer<typeof storeAddressSchema>
export type StoreAddressInput = z.infer<typeof storeAddressInputSchema>

export type DeliverySettingsResponse = {
  deliveryOptions: DeliveryOptionRecord[]
  storeAddress: StoreAddressRecord | null
  internationalOption: InternationalOptionRecord | null
}

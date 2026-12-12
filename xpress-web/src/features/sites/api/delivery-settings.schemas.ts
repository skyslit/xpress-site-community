import { z } from 'zod'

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
  dispatchTime: z.array(z.string()).default([]),
  timerBeforeInHours: z.string().default(''),
})

export const deliveryOptionSchema = z.object({
  id: z.string().optional(),
  title: z.string(),
  description: z.string().default(''),
  offerFreeDelivery: z.boolean(),
  minOrderValue: z.number(),
  enabled: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  expectedDeliveryDays: z.number().optional(),
  hideExpectedDeliveryEta: z.boolean().optional(),
  dispatchSettings: dispatchSettingsSchema.optional(),
  conditionalRates: z.array(conditionalRateSchema),
})

export const storeAddressSchema = z.object({
  name: z.string().optional(),
  phone: z.string().optional(),
  fullAddress: z.string(),
  city: z.string().optional(),
  pincode: z.string(),
  state: z.string().optional(),
  district: z.string().optional(),
  country: z.string().optional(),
})

export const internationalOptionSchema = z.object({
  internationalFee: z.number(),
  expectedDeliveryDays: z.number().optional(),
  hideExpectedDeliveryEta: z.boolean().optional(),
  offerFreeDelivery: z.boolean().optional(),
  minOrderValue: z.number().optional(),
  disableInternationalDelivery: z.boolean().optional(),
})

export const deliverySettingsResponseSchema = z.object({
  deliveryOptions: z.array(deliveryOptionSchema).default([]),
  storeAddress: storeAddressSchema.nullable().default(null),
  internationalOption: internationalOptionSchema.nullable().default(null),
})

export const deliveryOptionsPutResponseSchema = z.object({
  deliveryOptions: z.array(deliveryOptionSchema),
})

export const storeAddressPutResponseSchema = z.object({
  storeAddress: storeAddressSchema,
})

export const internationalOptionPutResponseSchema = z.object({
  internationalOption: internationalOptionSchema,
})

export const integrationStatusResponseSchema = z.object({
  shiprocket: z.object({
    status: z.enum(['connected', 'disconnected']),
  }),
})

export const shiprocketConnectionTestResultSchema = z.object({
  success: z.boolean(),
  errors: z.array(z.string()),
})

export type DeliveryOption = z.infer<typeof deliveryOptionSchema>
export type DispatchSettings = z.infer<typeof dispatchSettingsSchema>
export type StoreAddressRecord = z.infer<typeof storeAddressSchema>
export type InternationalOption = z.infer<typeof internationalOptionSchema>
export type DeliverySettings = z.infer<typeof deliverySettingsResponseSchema>
export type IntegrationStatus = z.infer<typeof integrationStatusResponseSchema>

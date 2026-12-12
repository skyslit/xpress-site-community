import { z } from 'zod'

export const logoSizeSchema = z.enum(['small', 'medium', 'large'])

export const siteLogoSchema = z.object({
  imageId: z.string(),
  originalImageId: z.string(),
  size: logoSizeSchema,
})

export const basicInfoSchema = z.object({
  businessName: z.string(),
  country: z.string(),
  gstin: z.string(),
  logo: siteLogoSchema,
})

export const basicInfoResponseSchema = z.object({
  basicInfo: basicInfoSchema,
})

export type LogoSize = z.infer<typeof logoSizeSchema>
export type BasicInfo = z.infer<typeof basicInfoSchema>

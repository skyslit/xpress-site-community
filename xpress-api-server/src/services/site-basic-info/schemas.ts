import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const logoSizeSchema = z.enum(['small', 'medium', 'large'])

export const siteLogoSchema = z.object({
  imageId: z.string(),
  originalImageId: z.string(),
  size: logoSizeSchema,
})

export const basicInfoSchema = z.object({
  businessName: z.string().trim().min(1, 'Business name is required'),
  country: z.string().trim().min(1, 'Country is required'),
  gstin: z.string().trim().transform((value) => value.toUpperCase()),
  logo: siteLogoSchema,
})

export const putBasicInfoBodySchema = z.object({
  basicInfo: basicInfoSchema,
})

export type BasicInfo = z.infer<typeof basicInfoSchema>
export type LogoSize = z.infer<typeof logoSizeSchema>

export class BasicInfoError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'BasicInfoError'
    this.status = status
  }
}

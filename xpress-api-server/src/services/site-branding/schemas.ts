import { z } from 'zod'

export const DEFAULT_PRIMARY_COLOR = '#2BA26F'
export const DEFAULT_PRIMARY_COLOR_NAME = 'Green'

export type Branding = {
  primaryColor: string
  primaryColorName: string
}

const expandShortHex = (hex: string): string =>
  hex
    .split('')
    .map((char) => `${char}${char}`)
    .join('')

export function normalizeHexColor(value: string): string | null {
  const cleaned = value.trim().replace(/^#/, '')
  if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`
  }
  if (/^[0-9A-Fa-f]{3}$/.test(cleaned)) {
    return `#${expandShortHex(cleaned).toUpperCase()}`
  }
  return null
}

export const brandingSchema = z
  .object({
    primaryColor: z.string(),
    primaryColorName: z
      .string()
      .trim()
      .max(50, 'Colour name must be 50 characters or fewer'),
  })
  .transform((value): Branding => ({
    primaryColor: normalizeHexColor(value.primaryColor) ?? '',
    primaryColorName: value.primaryColorName || 'Custom',
  }))
  .refine((value) => value.primaryColor.length > 0, {
    path: ['primaryColor'],
    message: 'Enter a valid hex colour (e.g. #2560E5)',
  })

export const putBrandingBodySchema = z.object({
  branding: brandingSchema,
})

export class BrandingError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'BrandingError'
    this.status = status
  }
}

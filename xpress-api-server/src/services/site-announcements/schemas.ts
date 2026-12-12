import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const MAX_ANNOUNCEMENT_TEXTS = 20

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

function softOptionalHex(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  return normalizeHexColor(value) ?? undefined
}

const strictOptionalHexSchema = z
  .string()
  .trim()
  .optional()
  .superRefine((value, ctx) => {
    if (!value) return
    if (!normalizeHexColor(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid hex colour (e.g. #2560E5)',
      })
    }
  })
  .transform((value) => {
    if (!value) return undefined
    return normalizeHexColor(value)!
  })

const announcementLinkSchema = z
  .object({
    type: z.enum(['no-link', 'product', 'category', 'page', 'external']).optional(),
    productId: z.string().optional(),
    categoryId: z.string().optional(),
    pageId: z.string().optional(),
    linkUrl: z.string().optional(),
    openInNewTab: z.boolean().optional(),
    productName: z.string().optional(),
    categoryTitle: z.string().optional(),
    pageName: z.string().optional(),
  })
  .optional()
  .transform((link) => {
    if (!link?.type || link.type === 'no-link') return undefined

    if (link.type === 'product') {
      const productId = link.productId?.trim()
      if (!productId) return undefined
      return {
        type: 'product' as const,
        productId,
        ...(link.productName?.trim() ? { productName: link.productName.trim() } : {}),
      }
    }

    if (link.type === 'category') {
      const categoryId = link.categoryId?.trim()
      if (!categoryId) return undefined
      return {
        type: 'category' as const,
        categoryId,
        ...(link.categoryTitle?.trim() ? { categoryTitle: link.categoryTitle.trim() } : {}),
      }
    }

    if (link.type === 'page') {
      const pageId = link.pageId?.trim()
      if (!pageId) return undefined
      return {
        type: 'page' as const,
        pageId,
        ...(link.pageName?.trim() ? { pageName: link.pageName.trim() } : {}),
      }
    }

    const linkUrl = link.linkUrl?.trim()
    if (!linkUrl) return undefined
    return {
      type: 'external' as const,
      linkUrl,
      ...(link.openInNewTab === true ? { openInNewTab: true } : {}),
    }
  })

export type AnnouncementLink = NonNullable<z.infer<typeof announcementLinkSchema>>

export type AnnouncementTextItem = {
  text: string
  textColor?: string
  link?: AnnouncementLink
}

export type Announcements = {
  enabled: boolean
  whatsappEnabled: boolean
  socialEnabled: boolean
  animation: 'marquee' | 'fade'
  backgroundColor?: string
  iconColor?: string
  whatsappTextColor?: string
  texts: AnnouncementTextItem[]
}

const announcementTextItemSchema = z
  .object({
    text: z.string().trim().min(1, 'Message text is required'),
    textColor: strictOptionalHexSchema,
    link: announcementLinkSchema,
  })
  .transform((item): AnnouncementTextItem => {
    const next: AnnouncementTextItem = { text: item.text }
    if (item.textColor) next.textColor = item.textColor
    if (item.link) next.link = item.link
    return next
  })

export const announcementsSchema = z
  .object({
    enabled: z.boolean(),
    whatsappEnabled: z.boolean(),
    socialEnabled: z.boolean(),
    animation: z.enum(['marquee', 'fade']),
    backgroundColor: strictOptionalHexSchema,
    iconColor: strictOptionalHexSchema,
    whatsappTextColor: strictOptionalHexSchema,
    texts: z
      .array(announcementTextItemSchema)
      .max(MAX_ANNOUNCEMENT_TEXTS, `At most ${MAX_ANNOUNCEMENT_TEXTS} messages allowed`),
  })
  .transform((value): Announcements => {
    const next: Announcements = {
      enabled: value.enabled,
      whatsappEnabled: value.whatsappEnabled,
      socialEnabled: value.socialEnabled,
      animation: value.animation,
      texts: value.texts,
    }
    if (value.backgroundColor) next.backgroundColor = value.backgroundColor
    if (value.iconColor) next.iconColor = value.iconColor
    if (value.whatsappTextColor) next.whatsappTextColor = value.whatsappTextColor
    return next
  })

export const putAnnouncementsBodySchema = z.object({
  announcements: announcementsSchema,
})

export function normalizeAnnouncementsFromDb(value: unknown): Announcements {
  const defaults: Announcements = {
    enabled: true,
    whatsappEnabled: false,
    socialEnabled: false,
    animation: 'marquee',
    texts: [],
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...defaults }
  }

  const raw = value as Record<string, unknown>
  const rawTexts = Array.isArray(raw.texts) ? raw.texts : []

  const texts: AnnouncementTextItem[] = []
  for (const item of rawTexts.slice(0, MAX_ANNOUNCEMENT_TEXTS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const row = item as Record<string, unknown>
    if (typeof row.text !== 'string') continue
    const text = row.text.trim()
    if (!text) continue

    const linkResult = announcementLinkSchema.safeParse(row.link)
    const next: AnnouncementTextItem = { text }
    const textColor = softOptionalHex(row.textColor)
    if (textColor) next.textColor = textColor
    if (linkResult.success && linkResult.data) next.link = linkResult.data
    texts.push(next)
  }

  const next: Announcements = {
    enabled: raw.enabled === true,
    whatsappEnabled: raw.whatsappEnabled === true,
    socialEnabled: raw.socialEnabled === true,
    animation: raw.animation === 'fade' ? 'fade' : 'marquee',
    texts,
  }

  const backgroundColor = softOptionalHex(raw.backgroundColor)
  const iconColor = softOptionalHex(raw.iconColor)
  const whatsappTextColor = softOptionalHex(raw.whatsappTextColor)
  if (backgroundColor) next.backgroundColor = backgroundColor
  if (iconColor) next.iconColor = iconColor
  if (whatsappTextColor) next.whatsappTextColor = whatsappTextColor
  return next
}

export class AnnouncementsError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'AnnouncementsError'
    this.status = status
  }
}

import { z } from 'zod'

export const MAX_ANNOUNCEMENT_TEXTS = 20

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

export const announcementTextItemSchema = z.object({
  text: z.string().min(1),
  textColor: z.string().optional(),
  link: announcementLinkSchema,
})

export const announcementsSchema = z.object({
  enabled: z.boolean(),
  whatsappEnabled: z.boolean(),
  socialEnabled: z.boolean(),
  animation: z.enum(['marquee', 'fade']),
  backgroundColor: z.string().optional(),
  iconColor: z.string().optional(),
  whatsappTextColor: z.string().optional(),
  texts: z.array(announcementTextItemSchema).max(MAX_ANNOUNCEMENT_TEXTS),
})

export const announcementsResponseSchema = z.object({
  announcements: announcementsSchema,
})

export type AnnouncementTextItem = z.infer<typeof announcementTextItemSchema>
export type Announcements = z.infer<typeof announcementsSchema>

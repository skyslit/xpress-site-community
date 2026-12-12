import { z } from 'zod'

export const SITE_NAV_LINK_TYPES = [
  'page',
  'product',
  'category',
  'collection',
  'custom-link',
] as const

export type SiteNavLinkType = (typeof SITE_NAV_LINK_TYPES)[number]

export const siteNavLinkSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(SITE_NAV_LINK_TYPES),
  openInNewTab: z.boolean().optional(),
  pageId: z.string().optional(),
  productId: z.string().optional(),
  categoryId: z.string().optional(),
  collectionId: z.string().optional(),
  href: z.string().optional(),
  targetName: z.string().optional(),
})

export const footerLinkSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  links: z.array(siteNavLinkSchema),
  tags: z
    .object({
      support: z.boolean().optional(),
    })
    .optional(),
})

export const navbarFooterSchema = z.object({
  navBarLinks: z.array(siteNavLinkSchema),
  footerLinks: z.array(footerLinkSectionSchema),
})

export type SiteNavLink = z.infer<typeof siteNavLinkSchema>
export type FooterLinkSection = z.infer<typeof footerLinkSectionSchema>
export type NavbarFooter = z.infer<typeof navbarFooterSchema>

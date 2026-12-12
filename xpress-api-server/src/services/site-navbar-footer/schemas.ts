import { z } from 'zod'

export const SITE_NAV_LINK_TYPES = [
  'page',
  'product',
  'category',
  'collection',
  'custom-link',
] as const

export type SiteNavLinkType = (typeof SITE_NAV_LINK_TYPES)[number]

export type SiteNavLink = {
  id: string
  label: string
  type: SiteNavLinkType
  openInNewTab?: boolean
  pageId?: string
  productId?: string
  categoryId?: string
  collectionId?: string
  href?: string
  targetName?: string
}

export type FooterLinkSection = {
  id: string
  title: string
  links: SiteNavLink[]
  tags?: { support?: boolean }
}

export type NavbarFooter = {
  navBarLinks: SiteNavLink[]
  footerLinks: FooterLinkSection[]
}

const optionalTrimmedString = z
  .string()
  .optional()
  .transform((value) => {
    if (!value) return undefined
    const trimmed = value.trim()
    return trimmed || undefined
  })

const siteNavLinkSchema = z
  .object({
    id: z.string().trim().min(1, 'Link id is required'),
    label: z.string().trim().min(1, 'Link label is required'),
    type: z.enum(SITE_NAV_LINK_TYPES),
    openInNewTab: z.boolean().optional(),
    pageId: optionalTrimmedString,
    productId: optionalTrimmedString,
    categoryId: optionalTrimmedString,
    collectionId: optionalTrimmedString,
    href: optionalTrimmedString,
    targetName: optionalTrimmedString,
  })
  .superRefine((link, ctx) => {
    if (link.type === 'page' && !link.pageId) {
      ctx.addIssue({ code: 'custom', message: 'pageId is required for page links', path: ['pageId'] })
    }
    if (link.type === 'product' && !link.productId) {
      ctx.addIssue({
        code: 'custom',
        message: 'productId is required for product links',
        path: ['productId'],
      })
    }
    if (link.type === 'category' && !link.categoryId) {
      ctx.addIssue({
        code: 'custom',
        message: 'categoryId is required for category links',
        path: ['categoryId'],
      })
    }
    if (link.type === 'collection' && !link.collectionId) {
      ctx.addIssue({
        code: 'custom',
        message: 'collectionId is required for collection links',
        path: ['collectionId'],
      })
    }
    if (link.type === 'custom-link' && !link.href) {
      ctx.addIssue({
        code: 'custom',
        message: 'href is required for custom links',
        path: ['href'],
      })
    }
  })
  .transform((link): SiteNavLink => {
    const next: SiteNavLink = {
      id: link.id,
      label: link.label,
      type: link.type,
    }
    if (link.openInNewTab === true) next.openInNewTab = true
    if (link.targetName) next.targetName = link.targetName

    if (link.type === 'page' && link.pageId) next.pageId = link.pageId
    if (link.type === 'product' && link.productId) next.productId = link.productId
    if (link.type === 'category' && link.categoryId) next.categoryId = link.categoryId
    if (link.type === 'collection' && link.collectionId) next.collectionId = link.collectionId
    if (link.type === 'custom-link' && link.href) next.href = link.href

    return next
  })

const footerSectionTagsSchema = z
  .object({
    support: z.boolean().optional(),
  })
  .optional()
  .transform((tags) => {
    if (!tags || tags.support !== true) return undefined
    return { support: true as const }
  })

const footerLinkSectionSchema = z
  .object({
    id: z.string().trim().min(1, 'Section id is required'),
    title: z.string().trim().min(1, 'Section title is required'),
    links: z.array(siteNavLinkSchema).default([]),
    tags: footerSectionTagsSchema,
  })
  .transform((section): FooterLinkSection => {
    const next: FooterLinkSection = {
      id: section.id,
      title: section.title,
      links: section.links,
    }
    if (section.tags) next.tags = section.tags
    return next
  })

export const navbarFooterSchema = z.object({
  navBarLinks: z.array(siteNavLinkSchema),
  footerLinks: z.array(footerLinkSectionSchema),
})

function readString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

function parseLinkType(value: unknown): SiteNavLinkType | null {
  if (
    value === 'page' ||
    value === 'product' ||
    value === 'category' ||
    value === 'collection' ||
    value === 'custom-link'
  ) {
    return value
  }
  return null
}

export function normalizeSiteNavLinkFromDb(value: unknown): SiteNavLink | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const id = readString(raw.id)
  if (!id) return null

  const type = parseLinkType(raw.type)
  if (!type) return null

  const label = readString(raw.label) || readString(raw.targetName) || 'Untitled link'

  const next: SiteNavLink = { id, label, type }
  if (raw.openInNewTab === true) next.openInNewTab = true
  const targetName = readString(raw.targetName)
  if (targetName) next.targetName = targetName

  if (type === 'page') {
    const pageId = readString(raw.pageId)
    if (!pageId) return null
    next.pageId = pageId
  } else if (type === 'product') {
    const productId = readString(raw.productId)
    if (!productId) return null
    next.productId = productId
  } else if (type === 'category') {
    const categoryId = readString(raw.categoryId)
    if (!categoryId) return null
    next.categoryId = categoryId
  } else if (type === 'collection') {
    const collectionId = readString(raw.collectionId)
    if (!collectionId) return null
    next.collectionId = collectionId
  } else {
    const href = readString(raw.href)
    if (!href) return null
    next.href = href
  }

  return next
}

export function normalizeNavLinksFromDb(value: unknown): SiteNavLink[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => normalizeSiteNavLinkFromDb(item))
    .filter((item): item is SiteNavLink => item !== null)
}

export function normalizeFooterSectionsFromDb(value: unknown): FooterLinkSection[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item): FooterLinkSection | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const raw = item as Record<string, unknown>
      const id = readString(raw.id)
      if (!id) return null
      const title = readString(raw.title) || 'Untitled section'
      const section: FooterLinkSection = {
        id,
        title,
        links: normalizeNavLinksFromDb(raw.links),
      }
      const tags = raw.tags
      if (tags && typeof tags === 'object' && !Array.isArray(tags)) {
        const support = (tags as Record<string, unknown>).support
        if (support === true) section.tags = { support: true }
      }
      return section
    })
    .filter((item): item is FooterLinkSection => item !== null)
}

export function normalizeNavbarFooterFromDb(
  navBarLinks: unknown,
  footerLinks: unknown,
): NavbarFooter {
  return {
    navBarLinks: normalizeNavLinksFromDb(navBarLinks),
    footerLinks: normalizeFooterSectionsFromDb(footerLinks),
  }
}

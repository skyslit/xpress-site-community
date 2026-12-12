import { STORE_NAV_ITEMS } from '@/features/sites/dashboard/config/nav-config'
import {
  SECTION_CAPABILITY,
  canSatisfySiteAccess,
  type SiteAccessRequirement,
} from './site-capabilities'

type RouteAccessRule = { prefix: string; access: SiteAccessRequirement }

const ROUTE_ACCESS_OVERRIDES: RouteAccessRule[] = [
  { prefix: 'settings/payment-methods', access: 'owner' },
  { prefix: 'settings/team', access: 'owner' },
  { prefix: 'settings/account-deletion', access: 'owner' },
  { prefix: 'settings/discount-coupons', access: 'offers' },
  { prefix: 'settings/collections', access: 'products' },
  { prefix: 'settings/tips-tutorials', access: 'any' },
  { prefix: 'settings/my-profile', access: 'any' },
  { prefix: 'reviews', access: 'orders' },
  { prefix: 'analytics', access: 'dashboard' },
]

const RULES_BY_LENGTH: RouteAccessRule[] = [
  ...ROUTE_ACCESS_OVERRIDES,
  ...STORE_NAV_ITEMS.flatMap((item) => [
    { prefix: item.segment ?? '', access: SECTION_CAPABILITY[item.id] },
    ...(item.children ?? []).map((child) => ({
      prefix: child.segment,
      access: SECTION_CAPABILITY[child.id],
    })),
  ]),
].sort((a, b) => b.prefix.length - a.prefix.length)

export function siteRelativePath(pathname: string, slug: string): string {
  const base = `/${slug}`
  if (pathname === base) return ''
  if (pathname.startsWith(`${base}/`)) return pathname.slice(base.length + 1)
  return ''
}

function requiredAccessForSitePath(path: string): SiteAccessRequirement | null {
  // Settings hub matches Expo Settings tab: any site member.
  // Subpaths still use longer overrides / the settings capability prefix.
  if (path === 'settings') return 'any'

  for (const rule of RULES_BY_LENGTH) {
    if (rule.prefix === '') {
      if (path === '') return rule.access
      continue
    }
    if (path === rule.prefix || path.startsWith(`${rule.prefix}/`)) {
      return rule.access
    }
  }
  return null
}

export function canAccessSitePath(
  roles: string[] | undefined,
  relativePath: string,
): boolean {
  const required = requiredAccessForSitePath(relativePath)
  if (required === null) return false
  return canSatisfySiteAccess(roles, required)
}

export function fallbackSiteHref(slug: string, roles: string[] | undefined): string {
  for (const path of STORE_NAV_ITEMS.map((item) => item.segment ?? '')) {
    if (canAccessSitePath(roles, path)) {
      return path ? `/${slug}/${path}` : `/${slug}`
    }
  }
  return `/${slug}`
}

import type { DashboardSection } from '@/features/sites/dashboard/config/nav-config'

export const SITE_CAPABILITY_ROLES = [
  'dashboard',
  'social',
  'orders',
  'products',
  'offers',
  'design',
  'settings',
] as const

export type SiteCapabilityRole = (typeof SITE_CAPABILITY_ROLES)[number]

export const SITE_CAPABILITY_OPTIONS: Array<{
  value: SiteCapabilityRole
  label: string
}> = [
  { value: 'dashboard', label: 'My Store' },
  { value: 'social', label: 'Social' },
  { value: 'orders', label: 'Orders' },
  { value: 'products', label: 'Products' },
  { value: 'offers', label: 'Offers' },
  { value: 'design', label: 'Design' },
  { value: 'settings', label: 'Settings' },
]

export const SECTION_CAPABILITY: Record<DashboardSection, SiteCapabilityRole> = {
  dashboard: 'dashboard',
  social: 'social',
  orders: 'orders',
  'abandoned-carts': 'orders',
  products: 'products',
  categories: 'products',
  offers: 'offers',
  design: 'design',
  settings: 'settings',
}

export const hasSiteCapability = (
  roles: string[] | undefined,
  capability: SiteCapabilityRole,
): boolean =>
  Boolean(
    roles?.includes('owner') ||
      roles?.includes('manager') ||
      roles?.includes(capability),
  )

export const isSiteOwner = (roles: string[] | undefined): boolean =>
  Boolean(roles?.includes('owner'))

/** Capability, owner-only, or any authenticated site member. */
export type SiteAccessRequirement = SiteCapabilityRole | 'owner' | 'any'

export const canSatisfySiteAccess = (
  roles: string[] | undefined,
  access: SiteAccessRequirement,
): boolean => {
  if (access === 'any') return true
  if (access === 'owner') return isSiteOwner(roles)
  return hasSiteCapability(roles, access)
}

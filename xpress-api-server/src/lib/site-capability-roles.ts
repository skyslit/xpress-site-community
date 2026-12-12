export const SITE_JOB_ROLES = ['owner', 'manager', 'custom'] as const
export type SiteJobRole = (typeof SITE_JOB_ROLES)[number]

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

const CAPABILITY_SET = new Set<string>(SITE_CAPABILITY_ROLES)

export function primaryJobRole(roles: string[]): SiteJobRole {
  if (roles.includes('owner')) return 'owner'
  if (roles.includes('manager')) return 'manager'
  return 'custom'
}

export function capabilityRolesFrom(roles: string[]): SiteCapabilityRole[] {
  return roles.filter((role): role is SiteCapabilityRole => CAPABILITY_SET.has(role))
}

export function buildSiteRoles(
  jobRole: SiteJobRole,
  customCapabilities: readonly SiteCapabilityRole[] = [],
): string[] {
  if (jobRole === 'owner') return ['owner']
  if (jobRole === 'manager') return ['manager']
  return ['custom', ...new Set(customCapabilities)]
}

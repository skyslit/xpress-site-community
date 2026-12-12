import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getSiteCurrency } from './index'

/** What a caller may do on a site through this API, named after the roles the endpoints require. */
export const PUBLIC_SITE_PERMISSIONS = ['products', 'orders'] as const
export type PublicSitePermission = (typeof PUBLIC_SITE_PERMISSIONS)[number]

/** Mirrors checkAccess: owners and managers pass every non-owner rule; others need the role itself. */
export function permissionsFromRoles(roles: string[]): PublicSitePermission[] {
  if (roles.includes('owner') || roles.includes('manager')) return [...PUBLIC_SITE_PERMISSIONS]
  return PUBLIC_SITE_PERMISSIONS.filter((permission) => roles.includes(permission))
}

const str = (value: unknown): string | null => (typeof value === 'string' && value ? value : null)

/**
 * The sites a caller can use through the public API, with what they may do on each. Sites where
 * the caller has none of the API's permissions are left out, as are deleted sites.
 */
export async function listPublicSites(accesses: Array<{ siteId: string; permissions: PublicSitePermission[] }>) {
  const usable = accesses.filter(
    (access) => access.permissions.length > 0 && ObjectId.isValid(access.siteId) && access.siteId.length === 24,
  )
  if (usable.length === 0) return { data: [] }

  const permissionsBySite = new Map(usable.map((access) => [access.siteId, access.permissions]))
  const docs = await getDb()
    .collection('sites')
    .find(
      { _id: { $in: usable.map((access) => new ObjectId(access.siteId)) }, isDeleted: { $ne: true } },
      { projection: { _id: 1, title: 1, companyName: 1, 'site.meta.domains': 1 } },
    )
    .sort({ createdAt: -1 })
    .toArray()

  const data = await Promise.all(
    docs.map(async (doc) => {
      const id = doc._id.toHexString()
      const rawDomains: unknown[] = Array.isArray(doc.site?.meta?.domains) ? doc.site.meta.domains : []
      const domains = rawDomains
        .map((entry: any) => ({ domain: str(entry?.domain), type: str(entry?.type) }))
        .filter((entry): entry is { domain: string; type: string | null } => entry.domain !== null)
      // A connected custom domain is what the merchant knows the store by; fall back to the primary subdomain.
      const domain =
        domains.find((entry) => entry.type === 'custom')?.domain ??
        domains.find((entry) => entry.type === 'primary')?.domain ??
        domains[0]?.domain ??
        null
      return {
        id,
        name: str(doc.title) ?? str(doc.companyName),
        domain,
        domains: domains.map((entry) => entry.domain),
        currency: await getSiteCurrency(id),
        permissions: permissionsBySite.get(id) ?? [],
      }
    }),
  )
  return { data }
}

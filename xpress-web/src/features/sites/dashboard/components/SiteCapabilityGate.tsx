import type { ReactNode } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import type { Site } from '@/features/sites/api/sites.api'
import {
  canAccessSitePath,
  fallbackSiteHref,
  siteRelativePath,
} from '@/features/sites/lib/site-route-access'

type SiteCapabilityGateProps = {
  site: Site
  children: ReactNode
}

export const SiteCapabilityGate = ({ site, children }: SiteCapabilityGateProps) => {
  const { slug = '' } = useParams<{ slug: string }>()
  const { pathname } = useLocation()
  const relative = siteRelativePath(pathname, slug)

  if (canAccessSitePath(site.roles, relative)) {
    return children
  }

  return <Navigate to={fallbackSiteHref(slug, site.roles)} replace />
}

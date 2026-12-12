import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { isSiteSlug, PATHS } from '../paths'

/** Keeps fixed app paths like /dashboard/orders from matching the site slug route. */
export const SiteSlugOnly = ({ children }: { children: ReactNode }) => {
  const { slug } = useParams<{ slug: string }>()

  if (!isSiteSlug(slug)) {
    return <Navigate to={PATHS.notFound} replace />
  }

  return <>{children}</>
}

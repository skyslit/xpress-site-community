import { useParams } from 'react-router-dom'
import { ApiError } from '@/lib/http/errors'
import { findSiteBySlug } from '../../hooks/useSiteBySlug'
import { useSites } from '../../hooks/useSites'
import type { Site } from '../../api/sites.api'

type ActiveSiteState =
  | { status: 'loading' }
  | { status: 'error'; refetch: () => void }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'ready'; site: Site }

export const useActiveSite = (): ActiveSiteState => {
  const { slug } = useParams<{ slug: string }>()
  const { data: sites, isLoading, isError, error, refetch } = useSites()

  if (isLoading) {
    return { status: 'loading' }
  }

  if (isError) {
    if (error instanceof ApiError && error.isForbidden) {
      return { status: 'forbidden' }
    }
    return { status: 'error', refetch: () => void refetch() }
  }

  const site = findSiteBySlug(sites, slug)

  if (!site) {
    return { status: 'not-found' }
  }

  return { status: 'ready', site }
}

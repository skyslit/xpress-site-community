import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { siteSocialPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { apiErrorMessage } from '@/lib/http/errors'
import { useInstagramAccount } from '../../hooks/useInstagram'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

/** Redirect nested social routes to hub when disconnected. */
export const RequireSocialConnected = ({ children }: { children: ReactNode }) => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const accountQuery = useInstagramAccount(site.siteId)

  if (accountQuery.isPending) {
    return <ScreenLoader label="Loading Social" />
  }

  if (accountQuery.isError) {
    return (
      <ErrorState
        title="Couldn't load Social"
        description={apiErrorMessage(accountQuery.error, 'Check your connection and try again.')}
        onRetry={() => void accountQuery.refetch()}
      />
    )
  }

  if (!accountQuery.data) {
    return <Navigate to={siteSocialPath(slug)} replace />
  }

  return children
}

import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Loader2Icon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { PATHS, sitePath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { useSites } from '../hooks/useSites'

type RootLocationState = {
  siteDeleted?: boolean
}

/** Redirect-only `/`: first ecommerce site, create when none, or calm empty after last delete. */
export const RootRedirectPage = () => {
  usePageTitle('Sites')
  const navigate = useNavigate()
  const location = useLocation()
  const siteDeleted =
    (location.state as RootLocationState | null)?.siteDeleted === true
  const { data: sites, isPending, isError, refetch } = useSites()

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load your sites"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  if (isPending || !sites) {
    return <RedirectPending />
  }

  if (sites.length === 0) {
    if (siteDeleted) {
      return (
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-foreground">
              Site deleted
            </h2>
            <p className="text-sm text-muted-foreground">
              Your site was removed from your account. You can create a new one
              whenever you’re ready.
            </p>
          </div>
          <Button onClick={() => navigate(PATHS.createSetup, { replace: true })}>
            Create a new site
          </Button>
        </div>
      )
    }
    return <Navigate to={PATHS.createSetup} replace />
  }

  const slug =
    sites.find((site) => site.ecommerceEnabled && site.slug)?.slug ??
    sites.find((site) => site.slug)?.slug

  if (!slug) {
    return (
      <ErrorState
        title="Couldn't open your site"
        description="Your site isn't ready to manage yet. Try again in a moment."
        onRetry={() => void refetch()}
      />
    )
  }

  return <Navigate to={sitePath(slug)} replace />
}

const RedirectPending = () => (
  <div className="flex justify-center py-16" role="status" aria-live="polite">
    <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
    <span className="sr-only">Loading</span>
  </div>
)

export default RootRedirectPage

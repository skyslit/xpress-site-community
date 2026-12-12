import { Navigate, Outlet, useMatch, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { PATHS } from '@/app/router/paths'
import { AppShell } from '@/app/layouts/AppShell'
import { useLogout } from '@/features/auth/hooks/useAuthMutations'
import { BusinessSiteAppOnlyScreen } from '../components/BusinessSiteAppOnlyScreen'
import { SiteCapabilityGate } from '../dashboard/components/SiteCapabilityGate'
import { SiteSubscriptionShell } from '../dashboard/components/SiteSubscriptionShell'
import { useActiveSite } from '../dashboard/hooks/useActiveSite'
import { useSites } from '../hooks/useSites'
import { getSiteCountry } from '../data/countries'

export const SitePage = () => {
  const activeSite = useActiveSite()
  const { data: sites } = useSites()
  const logout = useLogout()
  const navigate = useNavigate()
  const isEditWebsite = Boolean(useMatch('/:slug/design/edit-website'))

  if (activeSite.status === 'loading') {
    return <ScreenLoader />
  }

  if (activeSite.status === 'error') {
    return (
      <AppShell>
        <ErrorState
          title="Couldn't load your site"
          description="Check your connection and try again."
          onRetry={activeSite.refetch}
        />
      </AppShell>
    )
  }

  if (activeSite.status === 'forbidden') {
    return <Navigate to={PATHS.forbidden} replace />
  }

  if (activeSite.status === 'not-found') {
    return <Navigate to={PATHS.root} replace />
  }

  const { site } = activeSite
  const siteCountry = getSiteCountry(site)
  const outlet = (
    <SiteCapabilityGate site={site}>
      <Outlet
        context={{
          site,
          siteCountry,
          currencySymbol: siteCountry.currencySymbol,
          countryCode: siteCountry.countryCode,
          country: siteCountry.countryName,
        }}
      />
    </SiteCapabilityGate>
  )

  if (!site.ecommerceEnabled) {
    const hasEcommerceSite = sites?.some((entry) => entry.ecommerceEnabled && entry.slug)

    return (
      <BusinessSiteAppOnlyScreen
        confirmLabel={hasEcommerceSite ? 'Go to my store' : 'Sign out'}
        isPending={logout.isPending}
        onConfirm={() => {
          if (hasEcommerceSite) {
            navigate(PATHS.root, { replace: true })
            return
          }
          logout.mutate(undefined, {
            onSettled: () => toast.success('Signed out'),
          })
        }}
      />
    )
  }

  if (isEditWebsite) {
    return outlet
  }

  return (
    <AppShell site={site}>
      <SiteSubscriptionShell site={site}>{outlet}</SiteSubscriptionShell>
    </AppShell>
  )
}

export default SitePage

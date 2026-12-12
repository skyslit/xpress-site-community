import { AlertTriangleIcon, ArrowRightIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { siteSettingsPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useTradePolicies } from '../../hooks/useTradePolicies'

export const CartDisabledBanner = () => {
  const { site } = useSiteDashboardContext()
  const siteSlug = site.slug ?? ''
  const { data: tradePolicies } = useTradePolicies(site.siteId)

  if (!tradePolicies?.disableCartGlobally) {
    return null
  }

  return (
    <div
      role="alert"
      className="flex flex-col gap-2.5 rounded-lg border border-danger-border bg-danger-bg px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
        <AlertTriangleIcon
          className="mt-0.5 size-4 shrink-0 text-destructive sm:mt-0"
          aria-hidden="true"
        />
        <p className="text-sm leading-5 text-danger-foreground">
          Cart is disabled and your store is not accepting any order via the
          website.
        </p>
      </div>
      <Button asChild variant="destructive" size="sm" className="w-fit gap-1">
        <Link to={siteSettingsPath(siteSlug, 'returns-policies')}>
          Trade Settings
          <ArrowRightIcon className="size-3.5" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  )
}

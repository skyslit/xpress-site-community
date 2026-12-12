import { useParams } from 'react-router-dom'
import { ShoppingCartIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useProductSettings,
  useUpdateProductSettings,
} from '../../hooks/useProductSettings'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const ProductSettingsSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const {
    data: settings,
    isPending,
    isError,
    refetch,
  } = useProductSettings(siteId)
  const updateSettings = useUpdateProductSettings(siteId)

  usePageTitle(`Product Page · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading product settings" />
  }

  if (isError || !settings) {
    return (
      <ErrorState
        title="Couldn't load product settings"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
      <AppBreadcrumbs
        items={[
          { label: 'Design', href: siteDesignPath(slug) },
          { label: 'Product Page' },
        ]}
      />
      <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Product Page
          </h1>
          <p className="text-sm text-black max-lg:hidden dark:text-foreground">
            Configure global product settings for your store
          </p>
        </div>
        <SettingsCard title="Show/Hide">
          <PaymentConfigToggleRow
            id="show-stock-on-store"
            icon={ShoppingCartIcon}
            title="Stock details"
            subtitle="Show remaining stock on product pages when 5 or fewer items are left"
            checked={settings.showStockOnStore}
            disabled={updateSettings.isPending}
            onCheckedChange={(checked) => {
              updateSettings.mutate(
                { ...settings, showStockOnStore: checked },
                {
                  onError: (error) => {
                    toast.error(
                      apiErrorMessage(
                        error,
                        'Failed to update product settings'
                      )
                    )
                  },
                }
              )
            }}
          />
        </SettingsCard>
    </div>
  )
}

export default ProductSettingsSection

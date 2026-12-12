import { useState } from 'react'
import { toast } from 'sonner'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { deliverySettingsErrorMessage } from '@/features/sites/api/delivery-settings.messages'
import { apiErrorMessage } from '@/lib/http/errors'
import {
  disconnectShipmentProvider,
  fetchShipmentConnectUrl,
  fetchShipmentProviders,
} from '@/features/sites/api/shipment-providers.api'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useDeliverySettings, useSaveStoreAddress } from '../../hooks/useDeliverySettings'
import { ShiprocketCard } from '../../components/settings/shipping/ShiprocketCard'
import { StoreAddressCard } from '../../components/settings/shipping/StoreAddressCard'
import { DeliveryOptionsSection } from '../../components/settings/shipping/DeliveryOptionsSection'
import { ShipmentPluginDialog } from '../../components/orders/ShipmentPluginDialog'
import type {
  DeliveryTab,
  StoreAddressFormValues,
} from '../../lib/shipping-delivery'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const ShippingDeliverySection = () => {
  const { site, siteCountry } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const [tab, setTab] = useState<DeliveryTab>('domestic')
  const [pluginUrl, setPluginUrl] = useState('')
  const [pluginOpen, setPluginOpen] = useState(false)
  const [disconnectingId, setDisconnectingId] = useState('')
  const queryClient = useQueryClient()

  const siteId = site.siteId
  const isIndia = siteCountry.isIndia
  const {
    data: settings,
    isPending,
    isError,
    refetch,
  } = useDeliverySettings(siteId)
  const { data: shipmentProviders = [], isPending: providersPending } = useQuery({
    queryKey: ['shipment-providers', siteId],
    queryFn: () => fetchShipmentProviders(siteId),
    enabled: Boolean(siteId) && isIndia,
  })
  const saveAddress = useSaveStoreAddress(siteId)

  usePageTitle(`Shipping & Delivery · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading shipping settings" />
  }

  if (isError || !settings) {
    return (
      <ErrorState
        title="Couldn't load shipping settings"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  const handleSaveAddress = async (values: StoreAddressFormValues) => {
    try {
      await saveAddress.mutateAsync(values)
      toast.success('Store address updated')
    } catch (error) {
      toast.error(
        deliverySettingsErrorMessage(error, 'Failed to save store address'),
      )
      throw error
    }
  }

  const openConnect = async (providerId: string) => {
    try {
      const url = await fetchShipmentConnectUrl(siteId, providerId)
      setPluginUrl(url)
      setPluginOpen(true)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not open the connection page'))
    }
  }

  const handleDisconnect = async (providerId: string, name: string) => {
    try {
      setDisconnectingId(providerId)
      await disconnectShipmentProvider(siteId, providerId)
      toast.success(`${name} disconnected`)
      await queryClient.invalidateQueries({ queryKey: ['shipment-providers', siteId] })
    } catch (error) {
      toast.error(apiErrorMessage(error, `Failed to disconnect ${name}`))
    } finally {
      setDisconnectingId('')
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Shipping & Delivery' },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Shipping & Delivery
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Manage pickup location, delivery options, and courier
              integrations.
            </p>
          </div>
        </div>

        {isIndia ? (
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-foreground">
              Integrations
            </h2>
            {shipmentProviders.map((provider) => (
              <ShiprocketCard
                key={provider.id}
                name={provider.label || provider.name}
                description={provider.description}
                logoUrl={provider.logoUrl}
                connected={provider.connected}
                loading={providersPending}
                disconnectLoading={disconnectingId === provider.id}
                onConnect={() => void openConnect(provider.id)}
                onDisconnect={() =>
                  void handleDisconnect(provider.id, provider.label || provider.name)
                }
              />
            ))}
          </section>
        ) : null}

        <StoreAddressCard
          address={settings.storeAddress}
          onSave={handleSaveAddress}
          saving={saveAddress.isPending}
          isIndia={isIndia}
        />

        <DeliveryOptionsSection
          tab={tab}
          onTabChange={setTab}
          options={settings.deliveryOptions}
          internationalOption={settings.internationalOption}
          isIndia={isIndia}
          onAddDomestic={() =>
            navigate(siteSettingsPath(slug, 'shipping-delivery/domestic/new'))
          }
          onEditDomestic={(optionId) =>
            navigate(
              siteSettingsPath(slug, `shipping-delivery/domestic/${optionId}`),
            )
          }
          onEditInternational={() =>
            navigate(siteSettingsPath(slug, 'shipping-delivery/international'))
          }
        />

        <ShipmentPluginDialog
          open={pluginOpen}
          url={pluginUrl}
          title="Connect shipment provider"
          onOpenChange={(open) => {
            setPluginOpen(open)
            if (!open) {
              void queryClient.invalidateQueries({ queryKey: ['shipment-providers', siteId] })
            }
          }}
        />
      </div>
    </div>
  )
}

export default ShippingDeliverySection

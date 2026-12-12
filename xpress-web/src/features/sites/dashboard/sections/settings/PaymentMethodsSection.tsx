import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CreditCardIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { apiErrorMessage } from '@/lib/http/errors'
import { paymentMethodsAlertContent } from '@/features/sites/api/payment-methods.messages'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useConnectPaymentPlugin,
  useConnectUpi,
  usePaymentMethodsBoard,
  useUpdatePaymentMethods,
} from '../../hooks/usePaymentMethods'
import {
  useDisplaySettings,
  useUpdateDisplaySettings,
} from '../../hooks/useDisplaySettings'
import { PaymentMethodCard } from '../../components/settings/payment/PaymentMethodCard'
import { ConnectUpiDialog } from '../../components/settings/payment/ConnectUpiDialog'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'
import {
  isLastEnabledMethod,
  withMethodUpdate,
  type PaymentMethodRow,
} from '@/features/sites/lib/payment-methods'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

type InfoAlert = { title: string; description: string }

const PaymentMethodsSection = () => {
  const { site, siteCountry } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const [showUpiDialog, setShowUpiDialog] = useState(false)
  const [connectingId, setConnectingId] = useState<string | null>(null)
  const [infoAlert, setInfoAlert] = useState<InfoAlert | null>(null)

  const siteId = site.siteId
  const {
    data: board,
    isPending,
    isError,
    refetch,
  } = usePaymentMethodsBoard(siteId)
  const updateMethods = useUpdatePaymentMethods(siteId)
  const connectUpi = useConnectUpi(siteId)
  const connectPlugin = useConnectPaymentPlugin(siteId)
  const { data: displaySettings } = useDisplaySettings(siteId)
  const updateDisplaySettings = useUpdateDisplaySettings(siteId)
  const showPaymentBadges = displaySettings?.showPaymentBadges ?? true

  usePageTitle(`Payment Methods · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading payment methods" />
  }

  if (isError || !board) {
    return (
      <ErrorState
        title="Couldn't load payment methods"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  const { methods, rows: allRows } = board
  const showUpi = siteCountry.isIndia
  const rows = allRows.filter((row) => row.kind !== 'upi' || showUpi)
  const activeRows = rows.filter((row) => row.method.isEnabled)
  const availableRows = rows.filter((row) => !row.method.isEnabled)

  const persistMethods = async (next: typeof methods) => {
    try {
      await updateMethods.mutateAsync(next)
    } catch (error) {
      setInfoAlert(
        paymentMethodsAlertContent(error, 'Failed to update payment methods'),
      )
    }
  }

  const handleToggle = (row: PaymentMethodRow, enabled: boolean) => {
    if (!enabled && isLastEnabledMethod(methods, row.method.id)) {
      setInfoAlert({
        title: 'Payment method required',
        description: 'At least one payment method must be enabled.',
      })
      return
    }
    void persistMethods(
      withMethodUpdate(methods, row.method.id, { isEnabled: enabled }, row.method),
    )
  }

  const openConfig = (row: PaymentMethodRow) => {
    navigate(siteSettingsPath(slug, `payment-methods/${row.method.id}`))
  }

  const handlePluginConnect = async (row: PaymentMethodRow) => {
    if (!row.catalog || connectingId) return
    setConnectingId(row.method.id)
    try {
      const result = await connectPlugin.mutateAsync({
        methodId: row.method.id,
        catalog: row.catalog,
      })
      if (result.connected) {
        toast.success(`${row.displayName} connected`)
        openConfig(row)
        return
      }
      setInfoAlert({
        title: 'Connection incomplete',
        description: 'Finish connecting in the popup, then try again.',
      })
    } catch (error) {
      setInfoAlert(
        paymentMethodsAlertContent(error, 'Could not open payment connect'),
      )
    } finally {
      setConnectingId(null)
    }
  }

  const handlePrimaryAction = (row: PaymentMethodRow) => {
    if (row.kind === 'upi' && !row.method.isConnected) {
      setShowUpiDialog(true)
      return
    }
    if (row.kind === 'catalog' && !row.method.isConnected) {
      void handlePluginConnect(row)
      return
    }
    openConfig(row)
  }

  const handleReconnect = (row: PaymentMethodRow) => {
    if (row.kind === 'upi') {
      setShowUpiDialog(true)
      return
    }
    if (row.kind === 'catalog') {
      void handlePluginConnect(row)
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 md:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Payment Methods' },
          ]}
        />
        <div className="space-y-6 max-md:space-y-4">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground max-sm:text-base max-sm:tracking-normal sm:text-2xl">
              Payment Methods
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Manage how customers pay at checkout.
            </p>
          </div>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Active Payment Methods ({activeRows.length})
            </h2>
            <div className="grid gap-3 lg:grid-cols-2">
              {activeRows.map((row) => (
                <PaymentMethodCard
                  key={row.method.id}
                  row={row}
                  variant="active"
                  connecting={connectingId === row.method.id}
                  onToggle={(enabled) => handleToggle(row, enabled)}
                  onPrimaryAction={() => handlePrimaryAction(row)}
                  onReconnect={
                    row.kind === 'upi' || row.kind === 'catalog'
                      ? () => handleReconnect(row)
                      : undefined
                  }
                />
              ))}
            </div>
          </section>

          {availableRows.length > 0 && (
            <section className="space-y-3 pt-3">
              <h2 className="text-sm font-semibold text-foreground">
                Available Methods ({availableRows.length})
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {availableRows.map((row) => (
                  <PaymentMethodCard
                    key={row.method.id}
                    row={row}
                    variant="available"
                    connecting={connectingId === row.method.id}
                    onToggle={(enabled) => handleToggle(row, enabled)}
                    onPrimaryAction={() => handlePrimaryAction(row)}
                  />
                ))}
              </div>
            </section>
          )}

          <SettingsCard>
            <PaymentConfigToggleRow
              id="payment-badges"
              icon={CreditCardIcon}
              title="Payment Badges"
              subtitle="Display accepted payment method badges on product pages"
              checked={showPaymentBadges}
              disabled={updateDisplaySettings.isPending}
              onCheckedChange={(checked) => {
                updateDisplaySettings.mutate(
                  { showPaymentBadges: checked },
                  {
                    onError: (error) => {
                      toast.error(
                        apiErrorMessage(error, 'Failed to update payment badges'),
                      )
                    },
                  },
                )
              }}
            />
          </SettingsCard>

          <ConfirmDialog
            open={infoAlert != null}
            onOpenChange={(open) => {
              if (!open) setInfoAlert(null)
            }}
            title={infoAlert?.title ?? ''}
            description={infoAlert?.description}
            confirmLabel="OK"
            hideCancel
            onConfirm={() => setInfoAlert(null)}
          />

          <ConnectUpiDialog
            open={showUpiDialog}
            onOpenChange={setShowUpiDialog}
            initialUpiId={methods.find((m) => m.id === 'upi')?.upiId}
            loading={connectUpi.isPending}
            onConnect={async (upiId) => {
              await connectUpi.mutateAsync(upiId)
              toast.success('UPI connected')
              setShowUpiDialog(false)
            }}
          />
        </div>
      </div>
    </div>
  )
}

export default PaymentMethodsSection

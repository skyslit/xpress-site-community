import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarClockIcon, GiftIcon, PowerIcon, SaveIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { deliverySettingsErrorMessage } from '@/features/sites/api/delivery-settings.messages'
import type { InternationalOption } from '@/features/sites/api/delivery-settings.schemas'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { ExpectedDeliveryDialog } from '../../components/settings/shipping/ExpectedDeliveryDialog'
import {
  CurrencyInput,
  ShippingNavRow,
  ShippingToggleRow,
} from '../../components/settings/shipping/ShippingFormRows'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useDeliverySettings,
  useSaveInternationalOption,
} from '../../hooks/useDeliverySettings'
import { useIsInView } from '../../hooks/useIsInView'
import {
  formatExpectedDeliveryDaysPreview,
  formatInr,
} from '../../lib/shipping-delivery'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { deepEqual } from '@/lib/deep-equal'

type InternationalDeliveryFormProps = {
  slug: string
  initial: InternationalOption | null
  siteId: string
}

const toIntlDraft = (initial: InternationalOption | null) => ({
  fee: initial ? String(initial.internationalFee) : '',
  days: initial?.expectedDeliveryDays ?? 0,
  hideEta: initial?.hideExpectedDeliveryEta === true,
  offerFreeDelivery: initial?.offerFreeDelivery ?? false,
  minOrderValue:
    initial?.minOrderValue != null && initial.minOrderValue > 0
      ? String(initial.minOrderValue)
      : '',
  disabled: initial?.disableInternationalDelivery === true,
})

const InternationalDeliveryForm = ({
  slug,
  initial,
  siteId,
}: InternationalDeliveryFormProps) => {
  const { currencySymbol, country } = useSiteDashboardContext()
  const storeCountryName = (country || '').trim() || 'India'
  const saveInternational = useSaveInternationalOption(siteId)
  const [baseline, setBaseline] = useState(() => toIntlDraft(initial))
  const [fee, setFee] = useState(baseline.fee)
  const [days, setDays] = useState(baseline.days)
  const [hideEta, setHideEta] = useState(baseline.hideEta)
  const [offerFreeDelivery, setOfferFreeDelivery] = useState(
    baseline.offerFreeDelivery,
  )
  const [minOrderValue, setMinOrderValue] = useState(baseline.minOrderValue)
  const [disabled, setDisabled] = useState(baseline.disabled)
  const [showExpectedDialog, setShowExpectedDialog] = useState(false)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const draft = {
    fee,
    days,
    hideEta,
    offerFreeDelivery,
    minOrderValue,
    disabled,
  }
  const isDirty = !deepEqual(draft, baseline)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const saveDisabled = !isDirty || saveInternational.isPending

  const buildPayload = (): InternationalOption => ({
    internationalFee: Number(fee) || 0,
    expectedDeliveryDays: days,
    hideExpectedDeliveryEta: hideEta,
    offerFreeDelivery,
    minOrderValue: offerFreeDelivery ? Number(minOrderValue) || 0 : undefined,
    disableInternationalDelivery: disabled,
  })

  const handleSave = async () => {
    try {
      await saveInternational.mutateAsync(buildPayload())
      setBaseline(draft)
      toast.success('International delivery settings updated')
    } catch (error) {
      toast.error(
        deliverySettingsErrorMessage(
          error,
          'Failed to save international delivery settings',
        ),
      )
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            {
              label: 'Shipping & Delivery',
              href: siteSettingsPath(slug, 'shipping-delivery'),
            },
            { label: 'International' },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-2xl">
              International Delivery
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Set the fee and expected delivery for orders outside {storeCountryName}.
            </p>
          </div>
          <div ref={headerSaveRef} className="inline-flex shrink-0">
            <Button
              className="cursor-pointer gap-2"
              disabled={saveDisabled}
              loading={saveInternational.isPending}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Changes</span>
            </Button>
          </div>
        </div>

        <SettingsCard divided={false}>
          <div className="space-y-4 px-4 py-4">
            <Field>
              <FieldLabel htmlFor="intl-title">Title</FieldLabel>
              <Input id="intl-title" value="International Delivery" disabled />
            </Field>
          </div>
        </SettingsCard>

        <SettingsCard>
          <ShippingNavRow
            icon={CalendarClockIcon}
            title="Expected Delivery & Dispatch"
            subtitle={
              hideEta
                ? 'Hidden on storefront'
                : formatExpectedDeliveryDaysPreview(days)
            }
            onClick={() => setShowExpectedDialog(true)}
          />
          <ShippingToggleRow
            id="intl-free-delivery"
            icon={GiftIcon}
            title="Offer Free Delivery"
            subtitle="Waive shipping when the order is above a minimum value"
            checked={offerFreeDelivery}
            onCheckedChange={setOfferFreeDelivery}
          />
          {offerFreeDelivery && (
            <div className="px-4 pt-3 pb-4">
              <div className="max-w-48">
                <CurrencyInput
                  id="intl-min-order"
                  label="Minimum order value"
                  value={minOrderValue}
                  onChange={setMinOrderValue}
                />
              </div>
            </div>
          )}
        </SettingsCard>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            Fee Structure
          </h2>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border bg-muted/40 px-4 py-2.5">
              <p className="text-sm font-medium text-foreground">Base Fee</p>
            </div>
            <div className="px-4 py-3">
              <CurrencyInput
                id="intl-fee"
                label="Amount"
                value={fee}
                onChange={setFee}
              />
            </div>
          </div>
        </section>

        <SettingsCard>
          <ShippingToggleRow
            id="disable-intl"
            icon={PowerIcon}
            title="Disable International Delivery"
            subtitle="Hide this option from customers at checkout"
            checked={disabled}
            onCheckedChange={setDisabled}
          />
        </SettingsCard>

        <ExpectedDeliveryDialog
          open={showExpectedDialog}
          onOpenChange={setShowExpectedDialog}
          title="International Delivery"
          feeText={fee.trim() !== '' ? formatInr(Number(fee) || 0, currencySymbol) : `${currencySymbol}0.00`}
          initialDays={days}
          initialHideEta={hideEta}
          onSave={({ days: nextDays, hideExpectedDeliveryEta }) => {
            setDays(nextDays)
            setHideEta(hideExpectedDeliveryEta)
          }}
        />
      </div>

      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saveDisabled}
        loading={saveInternational.isPending}
        onSave={() => void handleSave()}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard changes?"
        description="You have unsaved changes. If you leave now, they will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmLeave}
      />
    </div>
  )
}

const InternationalDeliveryOptionSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const {
    data: settings,
    isPending,
    isError,
    refetch,
  } = useDeliverySettings(site.siteId)

  usePageTitle(`International Delivery · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading international delivery settings" />
  }

  if (isError || !settings) {
    return (
      <ErrorState
        title="Couldn't load delivery settings"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <InternationalDeliveryForm
      key={site.siteId}
      slug={slug}
      siteId={site.siteId}
      initial={settings.internationalOption}
    />
  )
}

export default InternationalDeliveryOptionSection

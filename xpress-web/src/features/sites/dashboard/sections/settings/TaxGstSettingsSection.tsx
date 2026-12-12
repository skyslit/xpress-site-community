import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { PercentIcon, ReceiptIcon, SaveIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { TaxSettings } from '@/features/sites/api/tax-settings.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useTaxSettings,
  useUpdateTaxSettings,
} from '../../hooks/useTaxSettings'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'
import { TaxConfigSummaryCard } from '../../components/settings/tax/TaxConfigSummaryCard'
import {
  GST_NUMBER_MAX_LENGTH,
  GST_RATE_MAX_LENGTH,
  HSN_SAC_MAX_LENGTH,
  INDIAN_STATES,
  fromTaxSettingsApi,
  getTaxConfigSummary,
  toTaxSettingsApi,
  type TaxGstSettings,
} from '../../lib/tax-gst'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'

type TaxGstSettingsFormProps = {
  settings: TaxSettings
  slug: string
  siteId: string
  taxLabel: string
  taxIdLabel: string
  isIndia: boolean
  defaultTaxRate: number
}

const TaxGstSettingsForm = ({
  settings,
  slug,
  siteId,
  taxLabel,
  taxIdLabel,
  isIndia,
  defaultTaxRate,
}: TaxGstSettingsFormProps) => {
  const updateSettings = useUpdateTaxSettings(siteId)
  const [draft, setDraft] = useState(() => fromTaxSettingsApi(settings))
  const defaultTaxRateLabel = String(defaultTaxRate)

  useEffect(() => {
    setDraft(fromTaxSettingsApi(settings))
  }, [settings])

  const baseline = fromTaxSettingsApi(settings)
  const isDirty =
    draft.gstEnabled !== baseline.gstEnabled ||
    draft.gstNumber !== baseline.gstNumber ||
    draft.selectedState !== baseline.selectedState ||
    draft.defaultGstRate !== baseline.defaultGstRate ||
    draft.defaultHsnSac !== baseline.defaultHsnSac ||
    draft.taxInclusive !== baseline.taxInclusive
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)

  const summary = getTaxConfigSummary(draft, { taxLabel, isIndia, defaultTaxRate })
  const saving = updateSettings.isPending

  const patchDraft = (patch: Partial<TaxGstSettings>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
  }

  const handleSave = async () => {
    try {
      await updateSettings.mutateAsync(toTaxSettingsApi(draft, defaultTaxRate))
      toast.success('Tax settings updated')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update tax settings'))
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: `Tax & ${taxLabel} Settings` },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Tax & {taxLabel} Settings
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Configure tax rates and {taxLabel} for your store.
            </p>
          </div>
        </div>
        <TaxConfigSummaryCard
          title={summary.title}
          body={summary.body}
          meta={summary.meta}
        />

        <SettingsCard>
          <PaymentConfigToggleRow
            id="enable-gst"
            icon={PercentIcon}
            title={`Enable ${taxLabel}`}
            subtitle={`Enable ${taxLabel} calculation for your business`}
            checked={draft.gstEnabled}
            disabled={saving}
            onCheckedChange={(checked) => patchDraft({ gstEnabled: checked })}
          />
        </SettingsCard>

        {draft.gstEnabled && (
          <SettingsCard title={`${taxLabel} details`} divided={false}>
            <div className="space-y-4 px-4 py-4">
              <Field>
                <FieldLabel htmlFor="gst-number">{taxIdLabel}</FieldLabel>
                <Input
                  id="gst-number"
                  value={draft.gstNumber}
                  maxLength={isIndia ? GST_NUMBER_MAX_LENGTH : undefined}
                  disabled={saving}
                  onChange={(e) =>
                    patchDraft({
                      gstNumber: isIndia
                        ? e.target.value.toUpperCase()
                        : e.target.value,
                    })
                  }
                  placeholder={
                    isIndia ? 'e.g. 22ABCDE1234F1Z5' : `Enter your ${taxIdLabel}`
                  }
                  autoCapitalize={isIndia ? 'characters' : undefined}
                  autoCorrect="off"
                  spellCheck={false}
                />
                <FieldDescription>
                  {isIndia
                    ? 'Enter your 15-character GST registration number'
                    : `Optional ${taxIdLabel} for invoices and store info`}
                </FieldDescription>
              </Field>

              {isIndia ? (
                <Field>
                  <FieldLabel htmlFor="registered-state">
                    Registered State
                  </FieldLabel>
                  <Select
                    value={draft.selectedState || undefined}
                    onValueChange={(value) =>
                      patchDraft({ selectedState: value })
                    }
                    disabled={saving}
                  >
                    <SelectTrigger id="registered-state" className="w-full">
                      <SelectValue placeholder="Select your registered state" />
                    </SelectTrigger>
                    <SelectContent>
                      {INDIAN_STATES.map((state) => (
                        <SelectItem key={state} value={state}>
                          {state}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    Select the state where your business is registered
                  </FieldDescription>
                </Field>
              ) : null}

              <Field>
                <FieldLabel htmlFor="default-gst-rate">
                  Default {taxLabel} Rate
                </FieldLabel>
                <div className="relative">
                  <Input
                    id="default-gst-rate"
                    inputMode="numeric"
                    value={draft.defaultGstRate}
                    maxLength={GST_RATE_MAX_LENGTH}
                    disabled={saving}
                    onChange={(e) =>
                      patchDraft({
                        defaultGstRate: e.target.value.replace(/\D/g, ''),
                      })
                    }
                    placeholder={defaultTaxRateLabel}
                    className="pr-8"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                    %
                  </span>
                </div>
                <FieldDescription>
                  Default {taxLabel} rate to apply to products (standard rate:{' '}
                  {defaultTaxRateLabel}%)
                </FieldDescription>
              </Field>

              {isIndia ? (
                <Field>
                  <FieldLabel htmlFor="default-hsn-sac">
                    Default HSN/SAC Code
                  </FieldLabel>
                  <Input
                    id="default-hsn-sac"
                    value={draft.defaultHsnSac}
                    maxLength={HSN_SAC_MAX_LENGTH}
                    disabled={saving}
                    onChange={(e) =>
                      patchDraft({ defaultHsnSac: e.target.value })
                    }
                    placeholder="e.g. 9983, 998314"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  <FieldDescription>
                    Default HSN code for goods or SAC code for services
                  </FieldDescription>
                </Field>
              ) : null}
            </div>
          </SettingsCard>
        )}

        <SettingsCard>
          <PaymentConfigToggleRow
            id="tax-inclusive"
            icon={ReceiptIcon}
            title="Tax Inclusive Pricing"
            subtitle={`All prices include tax (${taxLabel} will be shown separately in breakdown)`}
            checked={draft.taxInclusive}
            disabled={saving}
            onCheckedChange={(checked) => patchDraft({ taxInclusive: checked })}
          />
        </SettingsCard>

        <Button
          type="button"
          className="w-full gap-2"
          disabled={!isDirty || saving}
          loading={saving}
          onClick={() => void handleSave()}
        >
          <SaveIcon className="size-4" aria-hidden="true" />
          Save Tax Settings
        </Button>
      </div>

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

const TaxGstSettingsSection = () => {
  const { site, siteCountry } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId
  const isIndia = siteCountry.isIndia
  const taxLabel = siteCountry.taxLabel
  const taxIdLabel = siteCountry.taxIdLabel
  const defaultTaxRate = siteCountry.defaultTaxRate

  const {
    data: settings,
    isPending,
    isError,
    error,
    refetch,
  } = useTaxSettings(siteId)

  usePageTitle(`Tax & ${taxLabel} Settings · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading tax settings" />
  }

  if (isError || !settings) {
    return (
      <ErrorState
        title="Couldn't load tax settings"
        description={apiErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <TaxGstSettingsForm
      settings={settings}
      slug={slug}
      siteId={siteId}
      taxLabel={taxLabel}
      taxIdLabel={taxIdLabel}
      isIndia={isIndia}
      defaultTaxRate={defaultTaxRate}
    />
  )
}

export default TaxGstSettingsSection

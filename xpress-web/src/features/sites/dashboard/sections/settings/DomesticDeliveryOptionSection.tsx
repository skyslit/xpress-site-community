import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  CalendarClockIcon,
  GiftIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SaveIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { deliverySettingsErrorMessage } from '@/features/sites/api/delivery-settings.messages'
import type {
  DeliveryOption,
  DeliverySettings,
} from '@/features/sites/api/delivery-settings.schemas'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { ConditionalRateDialog } from '../../components/settings/shipping/ConditionalRateDialog'
import { ExpectedDeliveryDialog } from '../../components/settings/shipping/ExpectedDeliveryDialog'
import {
  CurrencyInput,
  FeeRateCard,
  ShippingNavRow,
  ShippingToggleRow,
} from '../../components/settings/shipping/ShippingFormRows'
import { deepEqual } from '@/lib/deep-equal'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useDeliverySettings,
  useUpdateDeliveryOptions,
} from '../../hooks/useDeliverySettings'
import { useIsInView } from '../../hooks/useIsInView'
import {
  DESCRIPTION_MAX_LENGTH,
  EMPTY_DISPATCH_SETTINGS,
  formatExpectedDeliveryDaysPreview,
  formatInr,
  fromPayloadRate,
  feeCardTitle,
  initialBaseFare,
  toPayloadRate,
  type ConditionalRateEntry,
  type DispatchSettings,
} from '../../lib/shipping-delivery'

function buildOptionPayload(
  form: {
    title: string
    description: string
    offerFreeDelivery: boolean
    minOrderValue: string
    enabled: boolean
    isDefault: boolean
    expectedDeliveryDays: number
    hideExpectedDeliveryEta: boolean
    dispatchSettings: DispatchSettings
    conditionalRates: ConditionalRateEntry[]
  },
  existingId: string | undefined,
  isIndia: boolean,
): DeliveryOption {
  return {
    id: existingId,
    title: form.title.trim(),
    description: form.description,
    offerFreeDelivery: form.offerFreeDelivery,
    minOrderValue: form.offerFreeDelivery ? Number(form.minOrderValue) || 0 : 0,
    enabled: form.enabled,
    isDefault: form.isDefault,
    expectedDeliveryDays: form.expectedDeliveryDays,
    hideExpectedDeliveryEta: form.hideExpectedDeliveryEta,
    dispatchSettings: form.dispatchSettings,
    conditionalRates: form.conditionalRates.map((entry) =>
      toPayloadRate(entry, isIndia),
    ),
  }
}

type DomesticDeliveryOptionFormProps = {
  slug: string
  siteName: string
  siteId: string
  settings: DeliverySettings
  isNew: boolean
  optionId?: string
  existing: DeliveryOption | null
  isIndia: boolean
}

const DomesticDeliveryOptionForm = ({
  slug,
  siteName,
  siteId,
  settings,
  isNew,
  optionId,
  existing,
  isIndia,
}: DomesticDeliveryOptionFormProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  const navigate = useNavigate()
  const updateOptions = useUpdateDeliveryOptions(siteId)

  const [title, setTitle] = useState(() => existing?.title ?? '')
  const [description, setDescription] = useState(
    () => existing?.description ?? '',
  )
  const [offerFreeDelivery, setOfferFreeDelivery] = useState(
    () => existing?.offerFreeDelivery ?? false,
  )
  const [minOrderValue, setMinOrderValue] = useState(() =>
    existing?.minOrderValue != null && existing.minOrderValue > 0
      ? String(existing.minOrderValue)
      : '',
  )
  const [conditionalRates, setConditionalRates] = useState<
    ConditionalRateEntry[]
  >(() =>
    existing?.conditionalRates?.length
      ? existing.conditionalRates.map(fromPayloadRate)
      : [initialBaseFare()],
  )
  const [enabled, setEnabled] = useState(() => existing?.enabled !== false)
  const [isDefault, setIsDefault] = useState(() => existing?.isDefault === true)
  const [expectedDeliveryDays, setExpectedDeliveryDays] = useState(
    () => existing?.expectedDeliveryDays ?? 0,
  )
  const [hideExpectedDeliveryEta, setHideExpectedDeliveryEta] = useState(
    () => existing?.hideExpectedDeliveryEta === true,
  )
  const [dispatchSettings, setDispatchSettings] = useState<DispatchSettings>(
    () => existing?.dispatchSettings ?? EMPTY_DISPATCH_SETTINGS,
  )
  const [showExpectedDialog, setShowExpectedDialog] = useState(false)
  const [showConditionalDialog, setShowConditionalDialog] = useState(false)
  const [removeRateIndex, setRemoveRateIndex] = useState<number | null>(null)
  const [optionAction, setOptionAction] = useState<
    'primary' | 'toggle' | 'delete' | null
  >(null)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const [baseline, setBaseline] = useState(() => ({
    title: existing?.title ?? '',
    description: existing?.description ?? '',
    offerFreeDelivery: existing?.offerFreeDelivery ?? false,
    minOrderValue:
      existing?.minOrderValue != null && existing.minOrderValue > 0
        ? String(existing.minOrderValue)
        : '',
    conditionalRates: existing?.conditionalRates?.length
      ? existing.conditionalRates.map(fromPayloadRate)
      : [initialBaseFare()],
    enabled: existing?.enabled !== false,
    isDefault: existing?.isDefault === true,
    expectedDeliveryDays: existing?.expectedDeliveryDays ?? 0,
    hideExpectedDeliveryEta: existing?.hideExpectedDeliveryEta === true,
    dispatchSettings: existing?.dispatchSettings ?? EMPTY_DISPATCH_SETTINGS,
  }))

  const draftSnapshot = {
    title,
    description,
    offerFreeDelivery,
    minOrderValue,
    conditionalRates,
    enabled,
    isDefault,
    expectedDeliveryDays,
    hideExpectedDeliveryEta,
    dispatchSettings,
  }
  const isDirty = !deepEqual(draftSnapshot, baseline)
  const { confirmOpen, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)
  const saveDisabled =
    !title.trim() || updateOptions.isPending || (!isNew && !isDirty)

  const pageTitle = isNew
    ? 'New Domestic Delivery'
    : title.trim() || existing?.title || 'Domestic delivery'
  usePageTitle(`${pageTitle} · ${siteName}`)

  const nextLowerGrams = useMemo(() => {
    const last = conditionalRates[conditionalRates.length - 1]
    if (!last) return 0
    if (last.upperRangeGrams != null) return last.upperRangeGrams
    if (conditionalRates.length >= 2) {
      const prev = conditionalRates[conditionalRates.length - 2]
      return prev.upperRangeGrams ?? prev.lowerRangeGrams ?? 0
    }
    return last.lowerRangeGrams ?? 0
  }, [conditionalRates])

  const lastRate = conditionalRates[conditionalRates.length - 1]
  const lastDeletableIndex =
    conditionalRates.length >= 3 && lastRate?.upperRangeGrams === undefined
      ? conditionalRates.length - 2
      : -1

  const listHref = siteSettingsPath(slug, 'shipping-delivery')

  const persistOptions = async (next: DeliveryOption[]) => {
    try {
      await updateOptions.mutateAsync(next)
      toast.success('Delivery options updated')
    } catch (error) {
      toast.error(
        deliverySettingsErrorMessage(
          error,
          'Failed to update delivery options',
        ),
      )
      throw error
    }
  }

  const handleSave = async () => {
    const payload = buildOptionPayload(
      {
        title,
        description,
        offerFreeDelivery,
        minOrderValue,
        enabled,
        isDefault: isNew ? settings.deliveryOptions.length === 0 : isDefault,
        expectedDeliveryDays,
        hideExpectedDeliveryEta,
        dispatchSettings,
        conditionalRates,
      },
      existing?.id,
      isIndia,
    )

    const next = isNew
      ? [...settings.deliveryOptions, payload]
      : settings.deliveryOptions.map((opt) =>
          opt.id === optionId ? { ...payload, id: optionId } : opt,
        )

    await persistOptions(next)
    allowLeave()
    navigate(listHref)
  }

  const handleMakePrimary = async () => {
    const next = settings.deliveryOptions.map((opt) => ({
      ...opt,
      isDefault: opt.id === optionId,
    }))
    await persistOptions(next)
    setIsDefault(true)
    setBaseline({ ...draftSnapshot, isDefault: true })
  }

  const handleToggleEnabled = async () => {
    if (enabled && isDefault) {
      toast.error('You cannot deactivate the primary delivery option.')
      return
    }
    const nextEnabled = !enabled
    const next = settings.deliveryOptions.map((opt) =>
      opt.id === optionId ? { ...opt, enabled: nextEnabled } : opt,
    )
    await persistOptions(next)
    setEnabled(nextEnabled)
    setBaseline({ ...draftSnapshot, enabled: nextEnabled })
  }

  const handleDelete = async () => {
    if (isDefault) {
      toast.error('You cannot delete the primary delivery option.')
      return
    }
    const next = settings.deliveryOptions.filter((opt) => opt.id !== optionId)
    if (next.length === 0) {
      toast.error('Keep at least one domestic delivery option.')
      return
    }
    await persistOptions(next)
    allowLeave()
    navigate(listHref)
  }

  const addConditionalRate = (entry: ConditionalRateEntry) => {
    setConditionalRates((prev) => {
      const next = [...prev]
      const last = next[next.length - 1]
      const hasExistingLastItem =
        last && last.upperRangeGrams === undefined && next.length > 1
      if (hasExistingLastItem) next.pop()
      next.push({ ...entry })
      next.push({
        withinDistrict: entry.withinDistrict,
        withinState: entry.withinState,
        outOfState: entry.outOfState,
        lowerRangeGrams: entry.upperRangeGrams,
        upperRangeGrams: undefined,
      })
      return next
    })
  }

  const removeConditionalRate = (index: number) => {
    if (index <= 0) return
    setConditionalRates((prev) => {
      const next = [...prev]
      if (index === 1) {
        next.splice(1, 2)
        return next
      }
      const prevTier = next[index - 1]
      next.splice(index, 1)
      next[index] = {
        ...next[index],
        withinDistrict: prevTier.withinDistrict,
        withinState: prevTier.withinState,
        outOfState: prevTier.outOfState,
        lowerRangeGrams: prevTier.upperRangeGrams ?? 0,
      }
      return next
    })
  }

  const updateRate = (
    index: number,
    field: 'withinDistrict' | 'withinState' | 'outOfState',
    value: string,
  ) => {
    setConditionalRates((prev) => {
      const next = [...prev]
      if (!next[index]) return next
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Shipping & Delivery', href: listHref },
            {
              label: isNew ? 'New option' : existing?.title || 'Edit option',
            },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="flex flex-wrap items-center gap-2 text-base font-semibold tracking-tight text-foreground sm:text-2xl">
              <span className="min-w-0 truncate">{pageTitle}</span>
              {isDefault ? (
                <Badge className="h-5 shrink-0 rounded-md px-2 text-xs font-medium">
                  Primary
                </Badge>
              ) : null}
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Set title, fees, and expected delivery for this option.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isNew ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="shrink-0"
                    aria-label="More actions"
                  >
                    <MoreHorizontalIcon className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-52">
                  {!isDefault && enabled ? (
                    <DropdownMenuItem
                      onClick={() => setOptionAction('primary')}
                    >
                      Make this primary
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem onClick={() => setOptionAction('toggle')}>
                    {enabled
                      ? 'Deactivate this option'
                      : 'Activate this option'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setOptionAction('delete')}
                  >
                    Delete this option
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            <div ref={headerSaveRef} className="inline-flex">
              <Button
                className="cursor-pointer gap-2"
                disabled={saveDisabled}
                loading={updateOptions.isPending}
                onClick={() => void handleSave()}
              >
                <SaveIcon className="size-4" aria-hidden="true" />
                <span className="sm:hidden">Save</span>
                <span className="hidden sm:inline">Save Changes</span>
              </Button>
            </div>
          </div>
        </div>

        <SettingsCard divided={false}>
          <div className="space-y-4 px-4 py-4">
            <Field>
              <FieldLabel htmlFor="option-title">
                Title{' '}
                <span className="font-normal text-muted-foreground">
                  (Required)
                </span>
              </FieldLabel>
              <Input
                id="option-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Eg: Express Delivery"
              />
            </Field>
            <Field>
              <div className="flex items-center justify-between gap-3">
                <FieldLabel htmlFor="option-description">
                  Description
                </FieldLabel>
                <span className="text-xs text-muted-foreground">
                  {description.length}/{DESCRIPTION_MAX_LENGTH}
                </span>
              </div>
              <Textarea
                id="option-description"
                value={description}
                maxLength={DESCRIPTION_MAX_LENGTH}
                onChange={(e) =>
                  setDescription(
                    e.target.value.slice(0, DESCRIPTION_MAX_LENGTH),
                  )
                }
                placeholder="Eg: Ships within 12 hours"
              />
            </Field>
          </div>
        </SettingsCard>

        <SettingsCard>
          <ShippingNavRow
            icon={CalendarClockIcon}
            title="Expected Delivery & Dispatch"
            subtitle={
              hideExpectedDeliveryEta
                ? 'Hidden on storefront'
                : formatExpectedDeliveryDaysPreview(expectedDeliveryDays)
            }
            onClick={() => setShowExpectedDialog(true)}
          />
          <ShippingToggleRow
            id="offer-free-delivery"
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
                  id="min-order-value"
                  label="Minimum order value"
                  value={minOrderValue}
                  onChange={setMinOrderValue}
                />
              </div>
            </div>
          )}
        </SettingsCard>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">
              Fee Structure
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5 hover:bg-background hover:opacity-80"
              onClick={() => setShowConditionalDialog(true)}
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              Add conditional rate
            </Button>
          </div>
          {conditionalRates.map((entry, index) => (
            <FeeRateCard
              key={index}
              title={feeCardTitle(entry, index)}
              idPrefix={`rate-${index}`}
              removable={index === lastDeletableIndex}
              onRemove={() => setRemoveRateIndex(index)}
              entry={entry}
              isIndia={isIndia}
              onChange={(field, value) => updateRate(index, field, value)}
            />
          ))}
        </section>

        <ExpectedDeliveryDialog
          open={showExpectedDialog}
          onOpenChange={setShowExpectedDialog}
          title={title.trim() || 'Domestic delivery'}
          description={description}
          feeText={
            conditionalRates[0]
              ? formatInr(Number(conditionalRates[0].withinDistrict) || 0, currencySymbol)
              : undefined
          }
          initialDays={expectedDeliveryDays}
          initialHideEta={hideExpectedDeliveryEta}
          showDispatchSettings
          initialDispatchSettings={dispatchSettings}
          onSave={({
            days,
            hideExpectedDeliveryEta: nextHide,
            dispatchSettings: nextDispatch,
          }) => {
            setExpectedDeliveryDays(days)
            setHideExpectedDeliveryEta(nextHide)
            setDispatchSettings(nextDispatch ?? EMPTY_DISPATCH_SETTINGS)
          }}
        />

        <ConditionalRateDialog
          open={showConditionalDialog}
          onOpenChange={setShowConditionalDialog}
          lowerRangeGrams={nextLowerGrams}
          isIndia={isIndia}
          onAdd={addConditionalRate}
        />

        <ConfirmDialog
          open={removeRateIndex != null}
          onOpenChange={(open) => {
            if (!open) setRemoveRateIndex(null)
          }}
          title="Remove this rate?"
          description={
            removeRateIndex != null && conditionalRates[removeRateIndex]
              ? `"${feeCardTitle(conditionalRates[removeRateIndex], removeRateIndex)}" will be removed from the fee structure.`
              : undefined
          }
          confirmLabel="Remove"
          variant="destructive"
          onConfirm={() => {
            if (removeRateIndex == null) return
            removeConditionalRate(removeRateIndex)
            setRemoveRateIndex(null)
          }}
        />

        <ConfirmDialog
          open={optionAction != null}
          onOpenChange={(open) => {
            if (updateOptions.isPending && !open) return
            if (!open) setOptionAction(null)
          }}
          title={
            optionAction === 'primary'
              ? 'Make this primary?'
              : optionAction === 'toggle'
                ? enabled
                  ? 'Deactivate this option?'
                  : 'Activate this option?'
                : 'Delete this option?'
          }
          description={
            optionAction === 'primary'
              ? `"${title.trim() || 'This option'}" will become the default delivery option at checkout.`
              : optionAction === 'toggle'
                ? enabled
                  ? `"${title.trim() || 'This option'}" will be hidden from customers at checkout.`
                  : `"${title.trim() || 'This option'}" will be available to customers at checkout again.`
                : `"${title.trim() || 'This option'}" will be permanently removed. This cannot be undone.`
          }
          confirmLabel={
            optionAction === 'primary'
              ? 'Make primary'
              : optionAction === 'toggle'
                ? enabled
                  ? 'Deactivate'
                  : 'Activate'
                : 'Delete'
          }
          variant={optionAction === 'delete' ? 'destructive' : 'default'}
          loading={updateOptions.isPending}
          onConfirm={() => {
            void (async () => {
              try {
                if (optionAction === 'primary') await handleMakePrimary()
                else if (optionAction === 'toggle') await handleToggleEnabled()
                else if (optionAction === 'delete') await handleDelete()
                setOptionAction(null)
              } catch {
                /* toast already shown in persistOptions / handlers */
              }
            })()
          }}
        />
      </div>

      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saveDisabled}
        loading={updateOptions.isPending}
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

const DomesticDeliveryOptionSection = () => {
  const { site, siteCountry } = useSiteDashboardContext()
  const isIndia = siteCountry.isIndia
  const { slug = '', optionId } = useParams<{
    slug: string
    optionId?: string
  }>()
  const isNew = optionId == null
  const {
    data: settings,
    isPending,
    isError,
    refetch,
  } = useDeliverySettings(site.siteId)

  if (isPending) {
    return <ScreenLoader label="Loading delivery option" />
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

  const existing = isNew
    ? null
    : (settings.deliveryOptions.find((opt) => opt.id === optionId) ?? null)

  if (!isNew && !existing) {
    return (
      <ErrorState
        title="Delivery option not found"
        description="This domestic delivery option does not exist."
      />
    )
  }

  return (
    <DomesticDeliveryOptionForm
      key={isNew ? 'new' : optionId}
      slug={slug}
      siteName={site.name}
      siteId={site.siteId}
      settings={settings}
      isNew={isNew}
      optionId={optionId}
      existing={existing}
      isIndia={isIndia}
    />
  )
}

export default DomesticDeliveryOptionSection

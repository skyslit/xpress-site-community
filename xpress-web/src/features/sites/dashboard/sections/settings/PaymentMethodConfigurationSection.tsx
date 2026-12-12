import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  BanknoteIcon,
  CreditCardIcon,
  SaveIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { paymentMethodsAlertContent } from '@/features/sites/api/payment-methods.messages'
import upiBadgeImage from '@/assets/images/payment/upi.png'
import rupayBadgeImage from '@/assets/images/payment/rupay-card.png'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { PaymentChargeEditorDialog } from '../../components/settings/payment/PaymentChargeEditorDialog'
import {
  PaymentAppearanceSection,
  PaymentCatalogOptions,
  PaymentCodOptions,
  PaymentUpiOptions,
} from '../../components/settings/payment/PaymentConfigFieldSections'
import {
  PaymentConfigSummaryCard,
  PaymentConfigToggleRow,
  PaymentConfigValueRow,
  PaymentConnectedAccountCard,
} from '../../components/settings/payment/PaymentConfigRows'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useConnectPaymentPlugin,
  usePaymentMethodsBoard,
  useUpdatePaymentMethods,
} from '../../hooks/usePaymentMethods'
import type { ChargeType, PaymentMethod } from '@/features/sites/api/payment-methods.schemas'
import {
  PAYMENT_INSTRUMENTS,
  catalogInsert,
  checkoutTitleFallback,
  formatChargePreview,
  hasEnabledOnlinePaymentMethod,
  paymentMethodConfigMeta,
  paymentMethodDraftKey,
  selectedInstrumentIds,
  withMethodUpdate,
} from '@/features/sites/lib/payment-methods'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { deepEqual } from '@/lib/deep-equal'

type ConfigDraft = {
  isEnabled: boolean
  label: string
  description: string
  sortOrder: string
  acceptedPaymentIds: string[]
  usingAcceptedOverride: boolean
  extraChargeEnabled: boolean
  extraChargeType: ChargeType
  extraChargeValue: string
  prePaymentEnabled: boolean
  prePaymentType: ChargeType
  prePaymentValue: string
  upiRequireTransactionId: boolean
}

const toDraft = (method: PaymentMethod): ConfigDraft => ({
  isEnabled: method.isEnabled,
  label: method.label ?? '',
  description: method.description ?? '',
  sortOrder: Number.isFinite(Number(method.sortOrder)) ? String(method.sortOrder) : '0',
  acceptedPaymentIds: selectedInstrumentIds(method.acceptedPayments),
  usingAcceptedOverride: method.acceptedPayments != null,
  extraChargeEnabled: method.extraChargeEnabled,
  extraChargeType: method.extraChargeType,
  extraChargeValue: String(method.extraChargeValue),
  prePaymentEnabled: method.prePaymentEnabled,
  prePaymentType: method.prePaymentType,
  prePaymentValue: String(method.prePaymentValue),
  upiRequireTransactionId: method.upiRequireTransactionId,
})

const buildSavedMethod = (
  method: PaymentMethod,
  draft: ConfigDraft,
): PaymentMethod => {
  const next: PaymentMethod = {
    ...method,
    isEnabled: draft.isEnabled,
    description: draft.description.trim(),
    extraChargeEnabled: draft.extraChargeEnabled,
    extraChargeType: draft.extraChargeType,
    extraChargeValue: Number(draft.extraChargeValue) || 0,
  }

  const label = draft.label.trim()
  if (label) next.label = label
  else delete next.label

  if (method.id === 'cod') {
    next.prePaymentEnabled = draft.prePaymentEnabled
    next.prePaymentType = draft.prePaymentType
    next.prePaymentValue = Number(draft.prePaymentValue) || 0
  }

  if (method.id === 'upi') {
    next.upiRequireTransactionId = draft.upiRequireTransactionId
  }

  if (method.id !== 'cod' && method.id !== 'upi') {
    const sortOrder = Number(draft.sortOrder.trim())
    next.sortOrder = Number.isFinite(sortOrder) ? sortOrder : 0
    if (draft.usingAcceptedOverride) {
      next.acceptedPayments = PAYMENT_INSTRUMENTS.filter((option) =>
        draft.acceptedPaymentIds.includes(option.id),
      ).map((option) => ({ id: option.id, label: option.label }))
    } else {
      delete next.acceptedPayments
    }
  }

  return next
}

const PaymentMethodConfigurationSection = () => {
  const { site, currencySymbol } = useSiteDashboardContext()
  const { slug = '', methodId: methodIdParam } = useParams<{
    slug: string
    methodId: string
  }>()

  const methodId = methodIdParam?.trim() || null
  const {
    data: board,
    isPending,
    isError,
    refetch,
  } = usePaymentMethodsBoard(site.siteId)
  const updateMethods = useUpdatePaymentMethods(site.siteId)
  const connectPlugin = useConnectPaymentPlugin(site.siteId)

  const row = board?.rows.find((entry) => entry.method.id === methodId) ?? null
  const catalog = row?.catalog ?? null
  const method =
    board?.methods.find((item) => item.id === methodId) ?? row?.method ?? null
  const meta = method ? paymentMethodConfigMeta(method, catalog) : null
  const isCod = methodId === 'cod'
  const isUpi = methodId === 'upi'
  const isCatalog = Boolean(methodId && !isCod && !isUpi)
  const SummaryIcon = isCod
    ? BanknoteIcon
    : isUpi
      ? SmartphoneIcon
      : CreditCardIcon

  const [draft, setDraft] = useState<ConfigDraft | null>(null)
  const [saved, setSaved] = useState<ConfigDraft | null>(null)
  const [showExtraEditor, setShowExtraEditor] = useState(false)
  const [showPrePaymentEditor, setShowPrePaymentEditor] = useState(false)
  const [editorType, setEditorType] = useState<ChargeType>('fixed')
  const [editorValue, setEditorValue] = useState('50')
  const [infoAlert, setInfoAlert] = useState<{
    title: string
    description: string
  } | null>(null)

  const methodKey = method ? paymentMethodDraftKey(method) : ''

  usePageTitle(
    meta ? `${meta.title} · ${site.name}` : `Payment · ${site.name}`,
  )

  useEffect(() => {
    if (!method) {
      setDraft(null)
      setSaved(null)
      return
    }
    const nextDraft = toDraft(method)
    setDraft(nextDraft)
    setSaved(nextDraft)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by methodKey
  }, [methodKey])

  const previewTitle = useMemo(() => {
    if (!method || !draft) return ''
    return draft.label.trim() || checkoutTitleFallback(method, catalog)
  }, [catalog, draft, method])

  const acceptedSummary = useMemo(() => {
    if (!draft) return ''
    if (draft.usingAcceptedOverride) {
      if (draft.acceptedPaymentIds.length === 0) return 'No instruments selected'
      return PAYMENT_INSTRUMENTS.filter((option) =>
        draft.acceptedPaymentIds.includes(option.id),
      )
        .map((option) => option.label)
        .join(', ')
    }
    const labels =
      catalog?.supportedPayments.map((payment) => payment.label).filter(Boolean) ?? []
    return labels.length > 0 ? labels.join(', ') : 'Using catalog default'
  }, [catalog, draft])

  const isDirty = draft != null && saved != null && !deepEqual(draft, saved)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)

  if (!methodId) {
    return (
      <ErrorState
        title="Payment method not found"
        description="This payment method does not exist."
      />
    )
  }

  if (isPending) {
    return <ScreenLoader label="Loading payment settings" />
  }

  if (isError || !board) {
    return (
      <ErrorState
        title="Couldn't load payment settings"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  if (!method || !meta || !draft || !saved) {
    return (
      <ErrorState
        title="Payment method not found"
        description="This payment method is not configured for your store yet."
        onRetry={() => void refetch()}
      />
    )
  }

  const hasOnline = hasEnabledOnlinePaymentMethod(
    withMethodUpdate(board.methods, methodId, { isEnabled: draft.isEnabled }, method),
  )
  const extraPreview = formatChargePreview(
    draft.extraChargeType,
    Number(draft.extraChargeValue) || 0,
    currencySymbol,
  )
  const prePreview = formatChargePreview(
    draft.prePaymentType,
    Number(draft.prePaymentValue) || 0,
    currencySymbol,
  )
  const badgeInstrumentIds = isCatalog
    ? new Set(
        draft.usingAcceptedOverride
          ? draft.acceptedPaymentIds
          : (catalog?.supportedPayments.map((payment) => payment.id) ?? []),
      )
    : new Set<string>()
  const badgeImages = [
    badgeInstrumentIds.has('upi')
      ? { src: upiBadgeImage, alt: 'UPI' }
      : null,
    badgeInstrumentIds.has('rupay')
      ? { src: rupayBadgeImage, alt: 'RuPay' }
      : null,
  ].filter((badge): badge is { src: string; alt: string } => badge != null)

  const patchDraft = (patch: Partial<ConfigDraft>) => {
    setDraft((prev) => ({ ...prev!, ...patch }))
  }

  const handleSave = async () => {
    if (!isDirty || updateMethods.isPending) return

    const nextMethod = buildSavedMethod(method, draft)
    const insert =
      catalog && isCatalog ? catalogInsert(catalog, method.isConnected) : method
    const nextMethods = withMethodUpdate(board.methods, methodId, nextMethod, insert)

    try {
      await updateMethods.mutateAsync(nextMethods)
      setSaved(draft)
      toast.success('Settings saved')
    } catch (error) {
      setInfoAlert(paymentMethodsAlertContent(error, 'Failed to save settings'))
    }
  }

  const handleReconnect = async () => {
    if (!catalog || !isCatalog) return
    try {
      const result = await connectPlugin.mutateAsync({
        methodId,
        catalog,
      })
      if (result.connected) {
        toast.success(`${meta.title} connected`)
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
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 md:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            {
              label: 'Payment Methods',
              href: siteSettingsPath(slug, 'payment-methods'),
            },
            { label: meta.title },
          ]}
        />
        <div className="space-y-6 max-md:space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-foreground max-md:text-base max-md:tracking-normal sm:text-2xl">
                {meta.title}
              </h1>
              <p className="text-sm text-black max-lg:hidden dark:text-foreground">
                {meta.description}
              </p>
            </div>
            <Button
              className="gap-2"
              disabled={!isDirty || updateMethods.isPending}
              loading={updateMethods.isPending}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Changes</span>
            </Button>
          </div>

          <PaymentConfigSummaryCard
            icon={SummaryIcon}
            title={previewTitle}
            chargeText={
              draft.extraChargeEnabled
                ? `+ ${extraPreview} extra charge`
                : 'No extra charge'
            }
            prePaymentText={
              isCod && hasOnline && draft.prePaymentEnabled
                ? `+ ${prePreview} pre-payment`
                : null
            }
            badgeImages={badgeImages.length > 0 ? badgeImages : undefined}
          />

          {isCatalog && method.isConnected && (
            <PaymentConnectedAccountCard
              icon={ShieldCheckIcon}
              title={`${catalog?.name || method.name} Account Connected`}
              subtitle="Online payments can now be collected"
              actionLabel={`Reconnect ${catalog?.name || method.name}`}
              onAction={() => void handleReconnect()}
              actionLoading={connectPlugin.isPending}
            />
          )}

          {isUpi && method.isConnected && (
            <PaymentConnectedAccountCard
              title={method.upiId ?? 'UPI Connected'}
              subtitle="Customers pay via this UPI ID"
            />
          )}

          <SettingsCard>
            <PaymentConfigToggleRow
              id={`${methodId}-enable`}
              title="Enable/Disable Method"
              subtitle={meta.enableSubtitle}
              checked={draft.isEnabled}
              onCheckedChange={(checked) => patchDraft({ isEnabled: checked })}
            />

            <PaymentConfigToggleRow
              id={`${methodId}-extra-charge`}
              title="Enable Extra Charge"
              subtitle="Collect extra charge for this payment method"
              checked={draft.extraChargeEnabled}
              onCheckedChange={(checked) =>
                patchDraft({ extraChargeEnabled: checked })
              }
            />

            {draft.extraChargeEnabled && (
              <PaymentConfigValueRow
                amountPreview={extraPreview}
                label="Extra charge at checkout"
                onModify={() => {
                  setEditorType(draft.extraChargeType)
                  setEditorValue(draft.extraChargeValue)
                  setShowExtraEditor(true)
                }}
              />
            )}

            {isCod && (
              <PaymentCodOptions
                hasOnline={hasOnline}
                prePaymentEnabled={draft.prePaymentEnabled}
                prePreview={prePreview}
                onChange={patchDraft}
                onEditAmount={() => {
                  setEditorType(draft.prePaymentType)
                  setEditorValue(draft.prePaymentValue)
                  setShowPrePaymentEditor(true)
                }}
              />
            )}

            {isUpi && (
              <PaymentUpiOptions
                requireTransactionId={draft.upiRequireTransactionId}
                onChange={patchDraft}
              />
            )}
          </SettingsCard>

          <PaymentAppearanceSection
            methodId={methodId}
            label={draft.label}
            description={draft.description}
            titlePlaceholder={checkoutTitleFallback(method, catalog)}
            subtitlePlaceholder={meta.description}
            onChange={patchDraft}
          />

          {isCatalog && (
            <PaymentCatalogOptions
              sortOrder={draft.sortOrder}
              acceptedPaymentIds={draft.acceptedPaymentIds}
              usingAcceptedOverride={draft.usingAcceptedOverride}
              acceptedSummary={acceptedSummary}
              onChange={patchDraft}
            />
          )}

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

          <PaymentChargeEditorDialog
            open={showExtraEditor}
            onOpenChange={setShowExtraEditor}
            editorType={editorType}
            onEditorTypeChange={setEditorType}
            editorValue={editorValue}
            onEditorValueChange={setEditorValue}
            onSave={() => {
              patchDraft({
                extraChargeType: editorType,
                extraChargeValue: editorValue,
                extraChargeEnabled: true,
              })
              setShowExtraEditor(false)
            }}
          />

          <PaymentChargeEditorDialog
            open={showPrePaymentEditor}
            onOpenChange={setShowPrePaymentEditor}
            title="Update Pre-Payment"
            description="Set a fixed amount or percentage customers must pay online before COD delivery."
            editorType={editorType}
            onEditorTypeChange={setEditorType}
            editorValue={editorValue}
            onEditorValueChange={setEditorValue}
            onSave={() => {
              patchDraft({
                prePaymentType: editorType,
                prePaymentValue: editorValue,
                prePaymentEnabled: true,
              })
              setShowPrePaymentEditor(false)
            }}
          />
        </div>
      </div>
    </div>
  )
}

export default PaymentMethodConfigurationSection

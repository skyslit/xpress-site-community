import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  BanIcon,
  CalendarOffIcon,
  ChevronRightIcon,
  EyeOffIcon,
  MessageCircleIcon,
  PackageXIcon,
  RotateCcwIcon,
  SaveIcon,
  ShieldIcon,
  ShoppingCartIcon,
  StarOffIcon,
  UserCheckIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { TradePolicies } from '@/features/sites/api/trade-policies.schemas'
import {
  MAX_RETURN_DAYS,
  WARRANTY_NOTE_MAX_LENGTH,
  WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT,
  WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT,
} from '@/features/sites/api/trade-policies.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useTradePolicies,
  useUpdateTradePolicies,
} from '../../hooks/useTradePolicies'
import { useIsInView } from '../../hooks/useIsInView'
import {
  usePutWhatsAppIntegration,
  useWhatsAppIntegration,
} from '../../hooks/useSiteIntegrations'
import {
  useUpdateWhatsAppNumber,
  useWhatsAppNumber,
} from '../../hooks/useWhatsAppNumber'
import whatsappIcon from '@/assets/icons/integrations/whatsapp.svg'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'
import { TaxConfigSummaryCard } from '../../components/settings/tax/TaxConfigSummaryCard'
import { EditWhatsAppNumberDialog } from '../../components/settings/returns/EditWhatsAppNumberDialog'
import { PolicyDocumentRow } from '../../components/settings/returns/PolicyDocumentRow'
import { WarrantyPeriodInput } from '../../components/settings/returns/WarrantyPeriodInput'
import { formatWhatsAppForDisplay } from '../../lib/whatsapp-number'
import { deepEqual } from '@/lib/deep-equal'
import {
  fromTradePoliciesApi,
  getTradePoliciesSummary,
  POLICY_DOCUMENT_ITEMS,
  toTradePoliciesApi,
  validateTradePoliciesDraft,
  type TradePoliciesDraft,
} from '@/features/sites/lib/trade-policies'

type ConfirmState = {
  title: string
  description: string
  confirmLabel: string
  variant?: 'default' | 'destructive'
  onConfirm: () => void
}

type ReturnsPoliciesFormProps = {
  settings: TradePolicies
  slug: string
  siteId: string
  siteName: string
}

const ReturnsPoliciesForm = ({
  settings,
  slug,
  siteId,
  siteName,
}: ReturnsPoliciesFormProps) => {
  const navigate = useNavigate()
  const updateSettings = useUpdateTradePolicies(siteId)
  const {
    data: whatsappRaw = '',
    isPending: whatsappLoading,
    isError: whatsappError,
  } = useWhatsAppNumber(siteId)
  const updateWhatsApp = useUpdateWhatsAppNumber(siteId)
  const {
    data: whatsappOrderNotify,
    isPending: whatsappOrderNotifyLoading,
    isError: whatsappOrderNotifyError,
  } = useWhatsAppIntegration(siteId)
  const putWhatsAppOrderNotify = usePutWhatsAppIntegration(siteId)
  const [draft, setDraft] = useState(() => fromTradePoliciesApi(settings))
  const [whatsappOrderUpdatesEnabled, setWhatsappOrderUpdatesEnabled] =
    useState<boolean | null>(null)
  const [savedWhatsappOrderUpdatesEnabled, setSavedWhatsappOrderUpdatesEnabled] =
    useState<boolean | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [whatsappDialogOpen, setWhatsappDialogOpen] = useState(false)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  usePageTitle(`Trade Settings · ${siteName}`)

  useEffect(() => {
    setDraft(fromTradePoliciesApi(settings))
  }, [settings])

  useEffect(() => {
    if (whatsappOrderUpdatesEnabled !== null) return
    if (whatsappOrderNotifyLoading || whatsappOrderNotifyError) return
    const enabled = whatsappOrderNotify?.enabled === true
    setWhatsappOrderUpdatesEnabled(enabled)
    setSavedWhatsappOrderUpdatesEnabled(enabled)
  }, [
    whatsappOrderNotify,
    whatsappOrderNotifyLoading,
    whatsappOrderNotifyError,
    whatsappOrderUpdatesEnabled,
  ])

  const baseline = fromTradePoliciesApi(settings)
  const tradeDirty = !deepEqual(draft, baseline)
  const whatsappDirty =
    whatsappOrderUpdatesEnabled !== null &&
    whatsappOrderUpdatesEnabled !== savedWhatsappOrderUpdatesEnabled
  const isDirty = tradeDirty || whatsappDirty
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const summary = getTradePoliciesSummary(draft)
  const saving =
    updateSettings.isPending || putWhatsAppOrderNotify.isPending
  const saveDisabled = !isDirty || saving
  const whatsappDisplay = whatsappLoading
    ? 'Loading…'
    : whatsappError
      ? 'Couldn’t load number'
      : formatWhatsAppForDisplay(whatsappRaw)

  const patchDraft = (patch: Partial<TradePoliciesDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
  }

  const handleWhatsappEnquiryToggle = (checked: boolean) => {
    if (!checked && draft.disableCartGlobally) {
      toast.error(
        'Since Cart is disabled, WhatsApp Enquiry must remain enabled so customers can still enquire.',
      )
      return
    }
    patchDraft({ whatsappEnquiryEnabled: checked })
  }

  const handleDisableCartGloballyToggle = (checked: boolean) => {
    if (checked) {
      if (!draft.whatsappEnquiryEnabled) {
        toast.error(
          'Since WhatsApp Enquiry is disabled, Cart must remain enabled so customers can still order.',
        )
        return
      }

      setConfirm({
        title: 'Disable cart globally?',
        description:
          'Your customers will not be able to place orders through your website.',
        confirmLabel: 'Disable',
        variant: 'destructive',
        onConfirm: () => {
          patchDraft({
            disableCartGlobally: true,
            disablePriceGlobally: false,
          })
          setConfirm(null)
        },
      })
      return
    }

    if (draft.disablePriceGlobally) {
      setConfirm({
        title: 'Enable cart globally?',
        description: 'Disable Price Globally will also be turned off.',
        confirmLabel: 'Enable Cart',
        onConfirm: () => {
          patchDraft({
            disableCartGlobally: false,
            disablePriceGlobally: false,
          })
          setConfirm(null)
        },
      })
      return
    }

    patchDraft({ disableCartGlobally: false, disablePriceGlobally: false })
  }

  const handleDisablePriceGloballyToggle = (checked: boolean) => {
    if (checked) {
      setConfirm({
        title: 'Disable price globally?',
        description:
          'Product prices will be hidden from your website for all customers.',
        confirmLabel: 'Disable',
        variant: 'destructive',
        onConfirm: () => {
          patchDraft({ disablePriceGlobally: true })
          setConfirm(null)
        },
      })
      return
    }

    patchDraft({ disablePriceGlobally: false })
  }

  const handleSave = async () => {
    if (tradeDirty) {
      const error = validateTradePoliciesDraft(draft)
      if (error) {
        toast.error(error)
        return
      }
    }

    try {
      if (tradeDirty) {
        await updateSettings.mutateAsync(toTradePoliciesApi(draft))
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update trade settings'))
      return
    }

    try {
      if (whatsappDirty && whatsappOrderUpdatesEnabled !== null) {
        await putWhatsAppOrderNotify.mutateAsync({
          enabled: whatsappOrderUpdatesEnabled,
        })
        setSavedWhatsappOrderUpdatesEnabled(whatsappOrderUpdatesEnabled)
      }
      toast.success('Trade settings updated')
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update WhatsApp setting'))
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Trade Settings' },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-2xl">
              Trade Settings
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Configure returns, warranty, reviews, enquiry, and storefront
              rules.
            </p>
          </div>
          <div ref={headerSaveRef} className="inline-flex shrink-0">
            <Button
              type="button"
              className="cursor-pointer gap-2"
              disabled={saveDisabled}
              loading={saving}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Settings</span>
            </Button>
          </div>
        </div>

        <TaxConfigSummaryCard
          title={summary.title}
          meta={summary.meta}
          className="border-action/20 bg-action/5 shadow-none hover:shadow-none"
        >
          <ul className="list-none space-y-0.5 text-xs leading-snug text-muted-foreground">
            {summary.items.map((item) => (
              <li key={item}>- {item}</li>
            ))}
          </ul>
        </TaxConfigSummaryCard>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">
            Returns & warranty
          </h2>
          <SettingsCard>
            <PaymentConfigToggleRow
              id="product-returns"
              icon={RotateCcwIcon}
              title="Product Returns"
              subtitle="Allow customers to return products"
              checked={draft.returnEnabled}
              disabled={saving}
              onCheckedChange={(checked) =>
                patchDraft({ returnEnabled: checked })
              }
            />
            {draft.returnEnabled && (
              <div className="space-y-2 px-4 py-4">
                <Field>
                  <FieldLabel htmlFor="return-days">Return Window</FieldLabel>
                  <div className="relative">
                    <Input
                      id="return-days"
                      inputMode="numeric"
                      value={draft.returnDays}
                      maxLength={3}
                      disabled={saving}
                      onChange={(e) =>
                        patchDraft({
                          returnDays: e.target.value.replace(/\D/g, ''),
                        })
                      }
                      placeholder="E.g. 30"
                      className="pr-14"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                      days
                    </span>
                  </div>
                  <FieldDescription>
                    Number of days customers have to return products (1–
                    {MAX_RETURN_DAYS})
                  </FieldDescription>
                </Field>
              </div>
            )}
            <PaymentConfigToggleRow
              id="product-warranty"
              icon={ShieldIcon}
              title="Product Warranty"
              subtitle="Offer a warranty period on products"
              checked={draft.warrantyEnabled}
              disabled={saving}
              onCheckedChange={(checked) =>
                patchDraft({ warrantyEnabled: checked })
              }
            />
            {draft.warrantyEnabled && (
              <div className="space-y-4 px-4 py-4">
                <Field>
                  <FieldLabel htmlFor="warranty-period">
                    Warranty Period
                  </FieldLabel>
                  <WarrantyPeriodInput
                    id="warranty-period"
                    value={draft.warrantyInput}
                    unit={draft.warrantyUnit}
                    disabled={saving}
                    onChange={({ value, unit }) =>
                      patchDraft({ warrantyInput: value, warrantyUnit: unit })
                    }
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="warranty-note">Warranty Note</FieldLabel>
                  <Textarea
                    id="warranty-note"
                    value={draft.warrantyNote}
                    maxLength={WARRANTY_NOTE_MAX_LENGTH}
                    disabled={saving}
                    onChange={(e) =>
                      patchDraft({ warrantyNote: e.target.value })
                    }
                    placeholder="e.g. Covers manufacturing defects only"
                    rows={3}
                  />
                  <FieldDescription>
                    Optional note shown with the warranty on the product page
                  </FieldDescription>
                </Field>
              </div>
            )}
          </SettingsCard>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Orders</h2>
          <SettingsCard>
            <PaymentConfigToggleRow
              id="allow-order-cancellation"
              icon={PackageXIcon}
              title="Allow Order Cancellation"
              subtitle="Let customers cancel their orders from the store"
              checked={draft.allowOrderCancellation}
              disabled={saving}
              onCheckedChange={(checked) =>
                patchDraft({ allowOrderCancellation: checked })
              }
            />
            {draft.allowOrderCancellation && (
              <PaymentConfigToggleRow
                id="require-merchant-approval"
                icon={UserCheckIcon}
                title="Require Approval for Unconfirmed Orders"
                subtitle="When enabled, unconfirmed orders also need your approval. When disabled, unconfirmed orders are cancelled immediately."
                checked={draft.requireMerchantApprovalForUnconfirmed}
                disabled={saving}
                onCheckedChange={(checked) =>
                  patchDraft({
                    requireMerchantApprovalForUnconfirmed: checked,
                  })
                }
              />
            )}
            <PaymentConfigToggleRow
              id="whatsapp-order-updates"
              icon={whatsappIcon}
              title="Send order updates to customers on WhatsApp"
              subtitle={
                whatsappOrderNotifyError
                  ? "Couldn't load this setting. Refresh the page and try again."
                  : 'When enabled, customers receive order status messages from Xpress WhatsApp. Turn off anytime to stop new messages.'
              }
              checked={whatsappOrderUpdatesEnabled === true}
              disabled={
                whatsappOrderUpdatesEnabled === null ||
                whatsappOrderNotifyError ||
                saving
              }
              onCheckedChange={setWhatsappOrderUpdatesEnabled}
            />
          </SettingsCard>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Reviews</h2>
          <SettingsCard>
            <PaymentConfigToggleRow
              id="disable-product-review"
              icon={StarOffIcon}
              title="Disable Product Review"
              subtitle="Turn off product reviews across your store"
              checked={draft.disableProductReview}
              disabled={saving}
              onCheckedChange={(checked) =>
                patchDraft(
                  checked
                    ? {
                        disableProductReview: true,
                        disablePublicReviewSubmissions: false,
                        requireManualApprovalForPublicReviewSubmissions: false,
                      }
                    : { disableProductReview: false },
                )
              }
            />
            {!draft.disableProductReview && (
              <>
                <PaymentConfigToggleRow
                  id="hide-review-date"
                  icon={CalendarOffIcon}
                  title="Hide Review Date"
                  subtitle="Hide the date shown on product reviews"
                  checked={draft.hideReviewDate}
                  disabled={saving}
                  onCheckedChange={(checked) =>
                    patchDraft({ hideReviewDate: checked })
                  }
                />
                <PaymentConfigToggleRow
                  id="disable-public-review-submissions"
                  icon={BanIcon}
                  title="Disable Public Review Submissions"
                  subtitle="Prevent customers from submitting reviews on the storefront"
                  checked={draft.disablePublicReviewSubmissions}
                  disabled={saving}
                  onCheckedChange={(checked) =>
                    patchDraft(
                      checked
                        ? {
                            disablePublicReviewSubmissions: true,
                            requireManualApprovalForPublicReviewSubmissions:
                              false,
                          }
                        : { disablePublicReviewSubmissions: false },
                    )
                  }
                />
                {!draft.disablePublicReviewSubmissions && (
                  <PaymentConfigToggleRow
                    id="require-manual-approval-reviews"
                    icon={UserCheckIcon}
                    title="Require Manual Approval for Public Review Submissions"
                    subtitle="New public submissions stay hidden until you approve them"
                    checked={
                      draft.requireManualApprovalForPublicReviewSubmissions
                    }
                    disabled={saving}
                    onCheckedChange={(checked) =>
                      patchDraft({
                        requireManualApprovalForPublicReviewSubmissions:
                          checked,
                      })
                    }
                  />
                )}
              </>
            )}
          </SettingsCard>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">
            Enquiry & cart
          </h2>
          <SettingsCard>
            <PaymentConfigToggleRow
              id="whatsapp-enquiry"
              icon={MessageCircleIcon}
              title="Enable WhatsApp Enquiry on Product Page"
              subtitle="Show a button on product pages that opens WhatsApp with a pre-filled message"
              checked={draft.whatsappEnquiryEnabled}
              disabled={saving}
              onCheckedChange={handleWhatsappEnquiryToggle}
            />
            {draft.whatsappEnquiryEnabled && (
              <div className="space-y-4 px-4 py-4">
                <button
                  type="button"
                  onClick={() => setWhatsappDialogOpen(true)}
                  disabled={
                    saving ||
                    updateWhatsApp.isPending ||
                    whatsappLoading ||
                    whatsappError
                  }
                  className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                  aria-label="Edit WhatsApp number"
                >
                  <span className="min-w-0 space-y-0.5">
                    <span className="block text-sm font-medium text-foreground">
                      WhatsApp Number
                    </span>
                    <span
                      className={cn(
                        'block text-sm',
                        whatsappDisplay
                          ? 'text-foreground'
                          : 'text-muted-foreground',
                      )}
                    >
                      {whatsappDisplay || 'Add WhatsApp number'}
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground/70"
                    aria-hidden="true"
                  />
                </button>

                <Field>
                  <FieldLabel htmlFor="whatsapp-button-label">
                    Button Label
                  </FieldLabel>
                  <Input
                    id="whatsapp-button-label"
                    value={draft.whatsappEnquiryButtonLabel}
                    disabled={saving}
                    onChange={(e) =>
                      patchDraft({
                        whatsappEnquiryButtonLabel: e.target.value,
                      })
                    }
                    placeholder={WHATSAPP_ENQUIRY_BUTTON_LABEL_DEFAULT}
                  />
                  <FieldDescription>
                    Text shown on the enquiry button
                  </FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="whatsapp-message-prefix">
                    Message Prefix
                  </FieldLabel>
                  <Textarea
                    id="whatsapp-message-prefix"
                    value={draft.whatsappEnquiryMessagePrefix}
                    disabled={saving}
                    onChange={(e) =>
                      patchDraft({
                        whatsappEnquiryMessagePrefix: e.target.value,
                      })
                    }
                    placeholder={WHATSAPP_ENQUIRY_MESSAGE_PREFIX_DEFAULT}
                    rows={3}
                  />
                  <FieldDescription>
                    Pre-filled text sent when a customer taps the button
                  </FieldDescription>
                </Field>
              </div>
            )}
            <PaymentConfigToggleRow
              id="disable-cart-globally"
              icon={ShoppingCartIcon}
              title="Disable Cart Globally"
              subtitle="Prevent customers from placing orders on your website"
              checked={draft.disableCartGlobally}
              disabled={saving}
              onCheckedChange={handleDisableCartGloballyToggle}
            />
            <div className={cn(!draft.disableCartGlobally && 'opacity-50')}>
              <PaymentConfigToggleRow
                id="disable-price-globally"
                icon={EyeOffIcon}
                title="Disable Price Globally"
                subtitle="Hide product prices from customers on your website"
                checked={draft.disablePriceGlobally}
                disabled={saving || !draft.disableCartGlobally}
                onCheckedChange={handleDisablePriceGloballyToggle}
              />
            </div>
          </SettingsCard>
        </section>

        <SettingsCard title="Policy documents">
          {POLICY_DOCUMENT_ITEMS.map((item) => (
            <PolicyDocumentRow
              key={item.id}
              title={item.title}
              description={item.description}
              icon={item.icon}
              onClick={() =>
                navigate(siteSettingsPath(slug, `returns-policies/${item.id}`))
              }
            />
          ))}
        </SettingsCard>

        <EditWhatsAppNumberDialog
          open={whatsappDialogOpen}
          onOpenChange={setWhatsappDialogOpen}
          initialValue={whatsappRaw}
          loading={updateWhatsApp.isPending}
          onSave={async (whatsapp) => {
            try {
              await updateWhatsApp.mutateAsync(whatsapp)
              toast.success(
                whatsapp
                  ? 'WhatsApp number updated'
                  : 'WhatsApp number cleared',
              )
              return true
            } catch (error) {
              toast.error(
                apiErrorMessage(error, 'Failed to update WhatsApp number'),
              )
              return false
            }
          }}
        />

        <ConfirmDialog
          open={confirm !== null}
          onOpenChange={(open) => {
            if (!open) setConfirm(null)
          }}
          title={confirm?.title ?? ''}
          description={confirm?.description}
          confirmLabel={confirm?.confirmLabel ?? 'Confirm'}
          variant={confirm?.variant}
          onConfirm={() => confirm?.onConfirm()}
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

      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saveDisabled}
        loading={saving}
        label="Save Settings"
        onSave={() => void handleSave()}
      />
    </div>
  )
}

const ReturnsPoliciesSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const {
    data: settings,
    isPending,
    isError,
    error,
    refetch,
  } = useTradePolicies(siteId)

  usePageTitle(`Trade Settings · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading trade settings" />
  }

  if (isError || !settings) {
    return (
      <ErrorState
        title="Couldn't load trade settings"
        description={apiErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <ReturnsPoliciesForm
      key={siteId}
      settings={settings}
      slug={slug}
      siteId={siteId}
      siteName={site.name}
    />
  )
}

export default ReturnsPoliciesSection

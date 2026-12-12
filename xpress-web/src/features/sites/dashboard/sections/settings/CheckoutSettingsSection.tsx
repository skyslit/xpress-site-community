import { useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  AsteriskIcon,
  ChevronRightIcon,
  MailIcon,
  MessageSquareIcon,
  PhoneIcon,
  PlusIcon,
  StickyNoteIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { apiErrorMessage } from '@/lib/http/errors'
import type { CheckoutSettings } from '@/features/sites/api/checkout-settings.schemas'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useCheckoutSettings,
  useUpdateCheckoutSettings,
} from '../../hooks/useCheckoutSettings'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { PaymentConfigToggleRow } from '../../components/settings/payment/PaymentConfigRows'
import { EditCheckoutMessageDialog } from '../../components/settings/checkout/EditCheckoutMessageDialog'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const CheckoutSettingsSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const {
    data: settings,
    isPending,
    isError,
    refetch,
  } = useCheckoutSettings(siteId)
  const updateSettings = useUpdateCheckoutSettings(siteId)
  const [messageDialogOpen, setMessageDialogOpen] = useState(false)

  usePageTitle(`Checkout Page · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading checkout settings" />
  }

  if (isError || !settings) {
    return (
      <ErrorState
        title="Couldn't load checkout settings"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  const saving = updateSettings.isPending
  const hasMessage = settings.checkoutNote.trim().length > 0

  const persistSettings = async (next: CheckoutSettings) => {
    try {
      await updateSettings.mutateAsync(next)
      return true
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update checkout settings'))
      return false
    }
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Checkout Page' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Checkout Page
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Customize what customers see and can do at checkout.
            </p>
          </div>
        </div>
        <SettingsCard title="Checkout options">
          <PaymentConfigToggleRow
            id="allow-customer-note"
            icon={MessageSquareIcon}
            title="Allow checkout note"
            subtitle="Allow customers to add a note on checkout"
            checked={settings.allowCustomerNote}
            disabled={saving}
            onCheckedChange={(checked) => {
              void persistSettings({
                ...settings,
                allowCustomerNote: checked,
              })
            }}
          />
          <div>
            <PaymentConfigToggleRow
              id="enable-checkout-note"
              icon={StickyNoteIcon}
              title="Custom Message"
              subtitle="Show a custom message on the checkout page"
              checked={settings.enableCheckoutNote}
              disabled={saving}
              onCheckedChange={(checked) => {
                void persistSettings({
                  ...settings,
                  enableCheckoutNote: checked,
                })
              }}
            />
            {settings.enableCheckoutNote ? (
              <div className="px-4 pb-4">
                <button
                  type="button"
                  onClick={() => setMessageDialogOpen(true)}
                  disabled={saving}
                  className="flex min-h-20 w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/20 px-3 py-4 text-left transition-colors hover:bg-muted/50 active:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                  aria-label={
                    hasMessage ? 'Edit custom message' : 'Add custom message'
                  }
                >
                  {hasMessage ? (
                    <>
                      <span className="min-w-0 flex-1 line-clamp-3 break-all text-sm text-muted-foreground whitespace-pre-wrap">
                        {settings.checkoutNote}
                      </span>
                      <ChevronRightIcon
                        className="size-4 shrink-0 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-action">
                      <PlusIcon className="size-4" aria-hidden="true" />
                      Add Message
                    </span>
                  )}
                </button>
              </div>
            ) : null}
          </div>
        </SettingsCard>

        <SettingsCard>
          <PaymentConfigToggleRow
            id="make-email-optional"
            icon={MailIcon}
            title="Make email on checkout optional"
            subtitle="Customers can complete checkout without entering an email"
            checked={settings.makeEmailOptional}
            disabled={saving}
            onCheckedChange={(checked) => {
              void persistSettings({
                ...settings,
                makeEmailOptional: checked,
              })
            }}
          />
        </SettingsCard>

        <SettingsCard>
          <PaymentConfigToggleRow
            id="enable-secondary-phone"
            icon={PhoneIcon}
            title="Ask for secondary phone number"
            subtitle="Show an additional phone number field on checkout"
            checked={settings.enableSecondaryPhone}
            disabled={saving}
            onCheckedChange={(checked) => {
              void persistSettings({
                ...settings,
                enableSecondaryPhone: checked,
              })
            }}
          />
          {settings.enableSecondaryPhone ? (
            <PaymentConfigToggleRow
              id="secondary-phone-required"
              icon={AsteriskIcon}
              title="Make secondary phone number required"
              subtitle={
                settings.secondaryPhoneRequired
                  ? 'Customers must enter a secondary phone number'
                  : 'Customers can skip the secondary phone number'
              }
              checked={settings.secondaryPhoneRequired}
              disabled={saving}
              onCheckedChange={(checked) => {
                void persistSettings({
                  ...settings,
                  secondaryPhoneRequired: checked,
                })
              }}
            />
          ) : null}
        </SettingsCard>

        <EditCheckoutMessageDialog
          open={messageDialogOpen}
          onOpenChange={setMessageDialogOpen}
          initialMessage={settings.checkoutNote}
          loading={saving}
          onSave={(message) =>
            persistSettings({ ...settings, checkoutNote: message })
          }
        />
      </div>
    </div>
  )
}

export default CheckoutSettingsSection

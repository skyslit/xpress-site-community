import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ExternalLinkIcon,
  MessageCircleIcon,
  SparklesIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { apiErrorMessage } from '@/lib/http/errors'
import { getPlatformStoreUrl, getStoreUrl } from '@/features/sites/lib/site-url'
import { isSiteOwner } from '@/features/sites/lib/site-capabilities'
import { getCurrentPlan, isLitePlan } from '@/features/sites/lib/subscription-helpers'
import { getPlanPrice } from '@/features/sites/lib/billing-plan-price'
import { useSitePayments } from '@/features/sites/hooks/useSitePayments'
import { useSubscriptionState } from '@/features/sites/hooks/useSubscriptionState'
import { DesignPreviewCard } from '../components/design/DesignPreviewCard'
import { DesignNavList } from '../components/design/DesignNavList'
import { SettingsCard } from '../components/settings/SettingsCard'
import { PaymentConfigToggleRow } from '../components/settings/payment/PaymentConfigRows'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { PublishChangesDialog } from '../site-editor/components/PublishChangesDialog'
import { useBuilderDrafts } from '../site-editor/hooks/useBuilderDrafts'
import { useTemplate } from '../hooks/useTemplate'
import {
  useUpdateWhatsAppWidget,
  useWhatsAppWidget,
} from '../hooks/useWhatsAppWidget'
import { DESIGN_NAV_ITEMS } from '../lib/design.config'

const DesignSection = () => {
  const { site, siteCountry } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const storeUrl = getStoreUrl(site)
  const previewUrl = getPlatformStoreUrl(site)

  const {
    data: template,
    isPending: isTemplatePending,
    isError: isTemplateError,
    error: templateError,
    refetch: refetchTemplate,
  } = useTemplate(site.siteId)

  const {
    data: widget,
    isPending: isWidgetPending,
    isError: isWidgetError,
    error: widgetError,
    refetch: refetchWidget,
  } = useWhatsAppWidget(site.siteId)
  const updateWidget = useUpdateWhatsAppWidget(site.siteId)
  const saving = updateWidget.isPending

  const { data: subscription } = useSubscriptionState(site.siteId)
  const { changePlan, isOpening: isUpgradingPlan } = useSitePayments(site)
  const isTrialMode = subscription?.isTrialMode === true
  const showBannerUpgrade =
    isSiteOwner(site.roles) &&
    (isLitePlan(getCurrentPlan(subscription)) || isTrialMode)
  const bannerUpgradeDescription = isTrialMode
    ? `Upgrade to the ${getPlanPrice('litePlus', siteCountry.countryCode).label} plan for a fully branded site`
    : 'Upgrade your plan to remove the branding badge from your storefront.'

  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false)
  const [modalCountryCode, setModalCountryCode] = useState('91')
  const [modalPhone, setModalPhone] = useState('')
  const [publishOpen, setPublishOpen] = useState(false)
  const { data: drafts } = useBuilderDrafts(site.siteId)
  const unpublishedChangeCount =
    (drafts?.pages.length ?? 0) + (drafts?.navbarFooter?.isDraft ? 1 : 0)

  usePageTitle(`Site Design · ${site.name}`)

  const canSaveWhatsApp = modalCountryCode.length > 0 && modalPhone.length > 5

  const handleWhatsAppToggle = (checked: boolean) => {
    if (checked && !widget?.whatsapp) {
      setModalCountryCode('91')
      setModalPhone('')
      setWhatsappModalOpen(true)
      return
    }

    updateWidget.mutate(
      { enabled: checked },
      {
        onSuccess: () => {
          toast.success(
            checked ? 'WhatsApp widget enabled' : 'WhatsApp widget disabled',
          )
        },
        onError: (error) => {
          toast.error(apiErrorMessage(error, 'Failed to update WhatsApp widget'))
        },
      },
    )
  }

  const handleSaveWhatsApp = () => {
    updateWidget.mutate(
      { enabled: true, whatsapp: `${modalCountryCode}${modalPhone}` },
      {
        onSuccess: () => {
          setWhatsappModalOpen(false)
          toast.success('WhatsApp widget enabled')
        },
        onError: (error) => {
          toast.error(apiErrorMessage(error, 'Failed to save WhatsApp number'))
        },
      },
    )
  }

  if (isTemplatePending || isWidgetPending) {
    return <ScreenLoader label="Loading design" />
  }

  if (isTemplateError || isWidgetError || !template || !widget) {
    return (
      <ErrorState
        title="Couldn't load design"
        description={apiErrorMessage(
          templateError ?? widgetError,
          'Check your connection and try again.',
        )}
        onRetry={() => {
          void refetchTemplate()
          void refetchWidget()
        }}
      />
    )
  }

  const templateName = template.name

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-2 pt-4 sm:space-y-8 sm:px-4 lg:px-6">
      <PageHeader
        title="Site Design"
        description="Customize what appears on your storefront."
        className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
        actions={
          <Button
            variant="outline"
            disabled={!storeUrl}
            onClick={() => window.open(storeUrl!, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLinkIcon aria-hidden="true" />
            View site
          </Button>
        }
      />

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:gap-12 2xl:gap-16">
        <aside className="min-w-0 xl:sticky xl:top-6">
          <DesignPreviewCard
            previewUrl={previewUrl}
            templateName={templateName}
            unpublishedChangeCount={unpublishedChangeCount}
            onChangeTemplate={() => navigate(siteDesignPath(slug, 'change-template'))}
            onEditWebsite={() => navigate(siteDesignPath(slug, 'edit-website'))}
            onReviewAndPublish={() => setPublishOpen(true)}
          />
        </aside>

        <div className="min-w-0 space-y-6 sm:space-y-8">
          <DesignNavList
            title="Choose what to display on site:"
            items={DESIGN_NAV_ITEMS}
            onItemClick={(id) => {
              navigate(siteDesignPath(slug, id))
            }}
          />

          {showBannerUpgrade ? (
            <SettingsCard divided={false} className="border-action/20 bg-action/5">
              <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-action/15 text-action">
                    <SparklesIcon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      Remove Made with Xpress banner
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {bannerUpgradeDescription}
                    </p>
                  </div>
                </div>
                <Button
                  variant="action"
                  className="shrink-0"
                  disabled={isUpgradingPlan}
                  onClick={() => void changePlan(siteDesignPath(slug))}
                >
                  Upgrade now
                </Button>
              </div>
            </SettingsCard>
          ) : null}

          <section className="sm:hidden">
            <h2 className="text-xs font-medium text-[#8B8B8B]">Show/Hide:</h2>
            <div className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-sm font-medium text-foreground">WhatsApp widget</p>
                <p className="text-xs leading-4 text-[#8E8E93]">
                  Enabling this will activate a floating WhatsApp widget on site. (Update
                  whatsapp number in social links)
                </p>
              </div>
              <Switch
                checked={widget.enabled}
                disabled={saving}
                className="shrink-0 data-checked:bg-[#34C759]"
                onCheckedChange={handleWhatsAppToggle}
                aria-label="WhatsApp widget"
              />
            </div>
          </section>

          <div className="hidden sm:block">
            <SettingsCard title="Show / Hide">
              <PaymentConfigToggleRow
                id="whatsapp-widget"
                icon={MessageCircleIcon}
                title="WhatsApp widget"
                subtitle="Show a floating WhatsApp button. Set the number under Social Links, or add one when enabling."
                checked={widget.enabled}
                onCheckedChange={handleWhatsAppToggle}
                disabled={saving}
              />
            </SettingsCard>
          </div>
        </div>
      </div>

      <PublishChangesDialog
        siteId={site.siteId}
        open={publishOpen}
        onOpenChange={setPublishOpen}
      />

      <Dialog open={whatsappModalOpen} onOpenChange={setWhatsappModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add WhatsApp number</DialogTitle>
            <DialogDescription>
              Enter the number customers will message when they tap the widget.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[5.5rem_1fr] gap-3">
            <div className="space-y-2">
              <Label htmlFor="wa-country">Code</Label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                  +
                </span>
                <Input
                  id="wa-country"
                  inputMode="numeric"
                  className="pl-6"
                  value={modalCountryCode}
                  disabled={saving}
                  onChange={(e) => setModalCountryCode(e.target.value.replace(/\D/g, ''))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-phone">Phone</Label>
              <Input
                id="wa-phone"
                inputMode="tel"
                placeholder="Phone number"
                value={modalPhone}
                disabled={saving}
                onChange={(e) => setModalPhone(e.target.value.replace(/\D/g, ''))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => setWhatsappModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={!canSaveWhatsApp || saving}
              onClick={handleSaveWhatsApp}
            >
              <MessageCircleIcon aria-hidden="true" />
              {saving ? 'Saving…' : 'Save & Enable'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default DesignSection

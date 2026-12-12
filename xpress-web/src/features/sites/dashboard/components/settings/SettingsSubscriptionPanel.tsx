import { useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  MoreVerticalIcon,
  StarIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FormBanner } from '@/components/common/FormBanner'
import { ApiError } from '@/lib/http/errors'
import { cn } from '@/lib/utils'
import { siteDashboardPath } from '@/app/router/paths'
import { useSitePayments } from '@/features/sites/hooks/useSitePayments'
import {
  customerIdFromState,
  formatPlanName,
  formatSubscriptionEndDate,
} from '@/features/sites/lib/subscription-display.utils'
import { getCurrentReturnPath } from '@/features/sites/lib/payment-redirect'
import { formatBillingMoney } from '@/features/sites/lib/billing-plan-price'
import { formatBytesShort } from '@/features/sites/api/site-files.api'
import { useSiteMediaUsage } from '../../hooks/useSiteFiles'
import { MediaPickerDialog } from '../media/MediaPickerDialog'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { SettingsCard } from './SettingsCard'

type SettingsSubscriptionPanelProps = {
  siteId: string
}

const statusCardClassName = 'rounded-2xl border-0 bg-white shadow-sm dark:bg-card'

const StorageProgressBar = ({
  usedBytes,
  limitBytes,
}: {
  usedBytes: number
  limitBytes: number
}) => (
  <div className="h-1.5 overflow-hidden rounded-full bg-[#E5E5EA]">
    <div
      className={cn(
        'h-full rounded-full',
        usedBytes >= limitBytes ? 'bg-destructive' : 'bg-[#2560E5]',
      )}
      style={{
        width: `${Math.min(100, (usedBytes / limitBytes) * 100)}%`,
      }}
    />
  </div>
)

export const SettingsSubscriptionPanel = ({ siteId }: SettingsSubscriptionPanelProps) => {
  const { slug } = useParams<{ slug: string }>()
  const { site, siteCountry } = useSiteDashboardContext()
  const returnTo = slug ? siteDashboardPath(slug, 'settings') : getCurrentReturnPath()

  const {
    state,
    subscriptionStatus,
    isActive,
    isProcessing,
    isPending,
    isError,
    isOpening,
    isFetching,
    paymentError,
    refetch,
    activateSite,
    changePlan,
    cancelSiteSubscription,
  } = useSitePayments(site)

  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [galleryOpen, setGalleryOpen] = useState(false)

  const mediaUsageQuery = useSiteMediaUsage(siteId)
  const mediaUsage = mediaUsageQuery.data

  const customer = state?.customer
  const subscription = customer?.subscription
  const notes = subscription?.notes
  const customerItemId = customerIdFromState(customer)
  const isCancelled = customer?.userCancelled === true || subscription?.status === 'cancelled'
  const isManualPay = customer?.manualPay === true
  const endDateLabel = formatSubscriptionEndDate(subscription?.current_end ?? null)

  const mediaPicker = (
    <MediaPickerDialog
      open={galleryOpen}
      siteId={siteId}
      cropType="gallery"
      allowVideo
      onComplete={() => {
        setGalleryOpen(false)
        void mediaUsageQuery.refetch()
      }}
      onCancel={() => setGalleryOpen(false)}
    />
  )

  const handleCancelConfirm = async () => {
    if (!customerItemId) {
      setCancelError('Subscription details unavailable. Refresh and try again.')
      return
    }
    setCancelError(null)
    setIsCancelling(true)
    try {
      await cancelSiteSubscription(customerItemId)
      setShowCancelDialog(false)
    } catch (cause) {
      const message =
        cause instanceof ApiError && cause.serverMessage
          ? cause.serverMessage
          : 'Failed to cancel subscription. Try again.'
      setCancelError(message)
    } finally {
      setIsCancelling(false)
    }
  }

  if (isPending) {
    return <Skeleton className="h-[72px] w-full rounded-2xl" aria-busy="true" />
  }

  if (isError) {
    return (
      <SettingsCard divided={false} className={statusCardClassName}>
        <div className="px-3 py-8 text-center">
          <p className="text-sm text-destructive">Error loading payment data</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </SettingsCard>
    )
  }

  if (isActive) {
    const planName = formatPlanName(notes?.plan)
    const isLite = notes?.plan === 'lite'
    const priceLabel =
      notes?.price != null
        ? `${formatBillingMoney(Number(notes.price), siteCountry.countryCode)} per ${notes?.frequency === 'monthly' ? 'month' : 'year'}`
        : null
    const dateLabel = isCancelled
      ? `Cancels on ${endDateLabel ?? 'N/A'}`
      : endDateLabel
        ? `Next payment on ${endDateLabel}`
        : null
    const statusDescription = isLite
      ? 'Your site is currently collecting leads.'
      : 'Your site supports custom domain connection and is currently collecting leads.'

    return (
      <>
        <SettingsCard className={statusCardClassName}>
          <div className="flex flex-col items-center gap-2.5 px-5 py-4 text-center">
            <div className="flex items-center justify-center gap-1.5">
              <CheckCircle2Icon
                className="size-[15px] shrink-0 text-[#16A34A]"
                aria-hidden="true"
              />
              <p className="font-plex text-[13px] font-medium leading-none text-black dark:text-foreground">
                Site is active
              </p>
            </div>
            <p className="font-inter text-xs font-normal text-[#635C71]">{statusDescription}</p>
          </div>

          <div className="px-5 py-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{planName}</p>
                {(priceLabel || dateLabel) && (
                  <p
                    className={cn(
                      'mt-0.5 font-inter text-xs font-normal text-[#635C71]',
                      isCancelled && 'text-destructive',
                    )}
                  >
                    {[priceLabel, dateLabel].filter(Boolean).join(' | ')}
                  </p>
                )}
                {mediaUsage ? (
                  <div className="mt-2.5">
                    <p className="font-inter text-xs font-normal tabular-nums text-[#635C71]">
                      Storage: {formatBytesShort(mediaUsage.usedBytes)} /{' '}
                      {formatBytesShort(mediaUsage.limitBytes)}
                    </p>
                    <div className="mt-2">
                      <StorageProgressBar
                        usedBytes={mediaUsage.usedBytes}
                        limitBytes={mediaUsage.limitBytes}
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {!isCancelled && !isManualPay ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={isCancelling}
                      aria-label="Subscription options"
                      className="shrink-0 text-muted-foreground"
                    >
                      <MoreVerticalIcon aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        setCancelError(null)
                        setShowCancelDialog(true)
                      }}
                    >
                      Cancel Subscription
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>

            <div className="mt-4 flex gap-2.5">
              <Button
                variant="outline"
                size="sm"
                loading={isOpening || isFetching}
                onClick={() => changePlan(returnTo)}
                className="h-11 flex-1 rounded-full bg-white font-inter font-medium dark:bg-card"
              >
                Change plan
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setGalleryOpen(true)}
                className="h-11 flex-1 rounded-full bg-white font-inter font-medium dark:bg-card"
              >
                Manage storage
              </Button>
            </div>
          </div>

          {paymentError && (
            <div className="px-5 pb-4">
              <FormBanner message={paymentError} />
            </div>
          )}
        </SettingsCard>

        {mediaPicker}

        <ConfirmDialog
          open={showCancelDialog}
          onOpenChange={setShowCancelDialog}
          title="Cancel Subscription"
          description="Are you sure you want to cancel your subscription? Your site will become inactive after the current billing period ends."
          confirmLabel="Cancel Subscription"
          variant="destructive"
          loading={isCancelling}
          onConfirm={handleCancelConfirm}
        />
        {cancelError && <FormBanner message={cancelError} />}
      </>
    )
  }

  if (isProcessing) {
    return (
      <SettingsCard className={statusCardClassName}>
        <div className="flex items-center justify-center gap-2 px-5 py-4 text-center">
          <div
            className="size-4 shrink-0 animate-spin rounded-full border-2 border-[#635C71] border-t-transparent"
            aria-hidden="true"
          />
          <p className="font-inter text-sm font-medium text-[#635C71]">Processing Payment</p>
        </div>
        <p className="px-5 py-4 text-center font-inter text-xs font-normal text-[#635C71]">
          Please wait a few minutes while we process your payment. Your site will be activated
          shortly.
        </p>
      </SettingsCard>
    )
  }

  const isHalted = subscriptionStatus === 'halted'

  return (
    <SettingsCard className={statusCardClassName}>
      <div className="flex flex-col items-center gap-1 px-5 py-4 text-center">
        <div className="flex items-center justify-center gap-2">
          <AlertTriangleIcon className="size-4 shrink-0 text-[#C45C26]" aria-hidden="true" />
          <p className="font-inter text-sm font-medium text-[#C45C26]">
            {isHalted ? 'Auto Pay Failed' : 'Site not activated'}
          </p>
        </div>
        <p className="font-inter text-xs font-normal text-[#C45C26]/90">
          {isHalted
            ? 'Your auto pay failed. Please pay manually to resume service.'
            : 'Activate this site to connect custom domain, and start getting visitors to your website'}
        </p>
      </div>

      <div className="px-5 pt-3 pb-4">
        <div className="flex items-center gap-3">
          {mediaUsage ? (
            <p className="min-w-0 flex-1 font-inter text-xs font-normal tabular-nums text-[#635C71]">
              Storage: {formatBytesShort(mediaUsage.usedBytes)} /{' '}
              {formatBytesShort(mediaUsage.limitBytes)}
            </p>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setGalleryOpen(true)}
            className="ml-auto hidden shrink-0 rounded-full bg-white font-inter font-medium dark:bg-card sm:inline-flex"
          >
            Manage storage
          </Button>
        </div>
        {mediaUsage ? (
          <div className="mt-2">
            <StorageProgressBar
              usedBytes={mediaUsage.usedBytes}
              limitBytes={mediaUsage.limitBytes}
            />
          </div>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setGalleryOpen(true)}
          className={cn(
            'h-11 w-full rounded-full bg-white font-inter font-medium dark:bg-card sm:hidden',
            mediaUsage && 'mt-3',
          )}
        >
          Manage storage
        </Button>
      </div>

      <div className="flex items-center gap-3 px-5 py-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#C5C0F5]">
          <StarIcon className="size-5 fill-white text-white" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Upgrade Your Plan</p>
          <p className="mt-0.5 font-inter text-xs font-normal text-[#635C71]">
            Keep your store 24/7 live
          </p>
        </div>
        <Button
          size="sm"
          loading={isOpening}
          onClick={() => activateSite(returnTo)}
          className="rounded-full bg-black font-inter font-medium text-white hover:bg-black/90 dark:bg-foreground dark:text-background"
        >
          {isHalted ? 'Pay Manually Now' : 'Subscribe'}
        </Button>
      </div>
      {paymentError ? <FormBanner message={paymentError} className="mx-5 mb-4" /> : null}

      {mediaPicker}
    </SettingsCard>
  )
}

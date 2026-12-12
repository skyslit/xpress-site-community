import { useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CheckIcon, ChevronRightIcon, CopyIcon, GlobeIcon } from 'lucide-react'
import { LottieSvg } from 'lottie-react'
import birdsAnimation from '@/assets/lotties/birds.json'
import confettiAnimation from '@/assets/lotties/confetti.json'
import externalArrow from '@/assets/images/right-45-degree-arrow.png'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormBanner } from '@/components/common/FormBanner'
import { requireUserId } from '@/lib/auth/token-store'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'
import { sitePath } from '@/app/router/paths'
import type { Site } from '../../api/sites.api'
import { updateSiteLiveStatus } from '../../api/subscription.api'
import { useOpenPaymentPage } from '../../hooks/useOpenPaymentPage'
import { getCurrentReturnPath } from '../../lib/payment-redirect'
import { getStoreUrl } from '../../lib/site-url'
import { TRIAL_DAYS } from '../../lib/subscription-helpers'
import { getSiteCountry } from '../../data/countries'
import { getPlanPrice } from '../../lib/billing-plan-price'

type LaunchStep = 'live' | 'trial'

type SiteLaunchWelcomeModalProps = {
  site: Site
  enableSiteTrialMode: boolean
  isTrialMode: boolean
}

const markSiteLaunchedInCache = (queryClient: QueryClient, siteId: string) => {
  queryClient.setQueryData<Site[]>(queryKeys.sites.all(requireUserId()), (prev) =>
    prev?.map((item) => (item.siteId === siteId ? { ...item, siteLaunched: true } : item)),
  )
}

const primaryButtonClass =
  'h-11 w-full gap-1 rounded-full bg-black font-inter text-sm font-semibold tracking-tight text-white shadow-[0_4px_8px_rgba(0,0,0,0.2)] hover:bg-black/90'

const secondaryButtonClass =
  'h-11 w-full gap-1.5 rounded-full border border-[#D3D7E5] bg-white font-inter text-sm font-semibold tracking-tight text-black shadow-none hover:bg-muted/40'

export const SiteLaunchWelcomeModal = ({
  site,
  enableSiteTrialMode,
  isTrialMode,
}: SiteLaunchWelcomeModalProps) => {
  const queryClient = useQueryClient()
  const { openPaymentPage, isOpening, error } = useOpenPaymentPage()
  const [open, setOpen] = useState(true)
  const [step, setStep] = useState<LaunchStep>('live')
  const [isMarkingLive, setIsMarkingLive] = useState(false)
  const [urlCopied, setUrlCopied] = useState(false)

  const storeUrl = getStoreUrl(site)
  const displayUrl = storeUrl?.replace(/^https?:\/\//, '') ?? null
  const showTrialNext = enableSiteTrialMode && isTrialMode
  const lockDismiss = showTrialNext || isMarkingLive || isOpening

  const markLiveAndClose = async () => {
    setIsMarkingLive(true)
    try {
      await updateSiteLiveStatus(site.siteId)
      markSiteLaunchedInCache(queryClient, site.siteId)
    } catch {
      // Dismiss for this session; next visit retries if still false.
    } finally {
      setIsMarkingLive(false)
      setOpen(false)
    }
  }

  const handleContinue = () => {
    if (showTrialNext) {
      setStep('trial')
      return
    }
    void markLiveAndClose()
  }

  const handleVisitSite = () => {
    if (!storeUrl) {
      toast.error('Store URL is not available yet.')
      return
    }
    window.open(storeUrl, '_blank', 'noopener,noreferrer')
  }

  const handleCopyUrl = async () => {
    if (!storeUrl) {
      toast.error('Store URL is not available yet.')
      return
    }

    try {
      await navigator.clipboard.writeText(storeUrl)
      setUrlCopied(true)
      toast.success('Store link copied to clipboard.')
      window.setTimeout(() => setUrlCopied(false), 2000)
    } catch {
      toast.error('Could not copy store link.')
    }
  }

  const handleSubscribe = async () => {
    const ok = await openPaymentPage({
      site,
      markLiveBeforePayment: true,
      returnTo: site.slug ? sitePath(site.slug) : getCurrentReturnPath(),
    })
    if (ok) markSiteLaunchedInCache(queryClient, site.siteId)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !lockDismiss) void markLiveAndClose()
      }}
    >
      <DialogContent
        showCloseButton={!lockDismiss}
        className={cn(
          'gap-0 overflow-hidden p-0 sm:max-w-md',
          step === 'trial' ? 'sm:max-w-[26rem]' : 'sm:max-w-lg',
        )}
        onEscapeKeyDown={(event) => {
          if (lockDismiss) event.preventDefault()
        }}
        onInteractOutside={(event) => {
          if (lockDismiss) event.preventDefault()
        }}
      >
        {step === 'trial' ? (
          <>
            <div className="animate-in fade-in px-5 pt-8 pb-2 duration-300">
              <DialogHeader className="items-center gap-0 text-center sm:text-center">
                <div className="mb-3 flex justify-center">
                  <span className="rounded-full bg-[#1E6BE5] px-2 py-1 font-inter text-[11px] font-bold tracking-wide text-white">
                    FREE TRIAL
                  </span>
                </div>
                <DialogTitle className="max-w-[15rem] font-bricolage text-xl font-light leading-tight tracking-wide text-black sm:text-2xl">
                  Your{' '}
                  <span className="font-semibold underline underline-offset-4">
                    {TRIAL_DAYS}-day Free Trial
                  </span>{' '}
                  Starts Now
                </DialogTitle>
                <DialogDescription className="mt-4 max-w-[18rem] font-plex text-sm leading-5 text-[#333333]">
                  Explore Xpress Site and see how it elevates your business. You can subscribe anytime
                  before the trial expires to keep your site alive.
                </DialogDescription>
              </DialogHeader>

              <FormBanner message={error} className="mt-4" />
            </div>

            <div className="w-full" aria-hidden="true">
              <LottieSvg
                src={birdsAnimation}
                autoplay
                loop
                className="mx-auto h-[140px] w-full max-w-full"
              />
            </div>

            <div className="border-t border-dashed border-black/50 opacity-50" aria-hidden="true" />

            <DialogFooter className="flex-col gap-2.5 px-5 py-5 sm:flex-col [&>button]:flex-none">
              <Button
                className={primaryButtonClass}
                loading={isMarkingLive}
                onClick={() => void markLiveAndClose()}
              >
                Let&apos;s continue on Trial
                <ChevronRightIcon className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                className={secondaryButtonClass}
                loading={isOpening}
                onClick={() => void handleSubscribe()}
              >
                Subscribe now for just{' '}
                {getPlanPrice('lite', getSiteCountry(site).countryCode).label}/mo
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="relative min-h-[260px] px-5 pt-8 pb-5 sm:min-h-[300px]">
              <DialogHeader className="relative z-10 items-center gap-0 text-center sm:text-center">
                <DialogTitle className="font-bricolage text-xl font-bold tracking-tight text-[#1A1A1A] sm:text-2xl">
                  Your site is live!
                </DialogTitle>
                <DialogDescription className="mt-2 mb-4 max-w-[20rem] px-2 font-plex text-sm leading-5 text-[#666666]">
                  Start sharing your website and welcome your first visitors.
                </DialogDescription>

                <div className="relative z-10 flex h-12 w-full items-center gap-1 rounded-xl border-[1.5px] border-[#E8E8E8] bg-white py-1.5 pr-1.5 pl-3 shadow-[0_4px_8px_rgba(0,0,0,0.15)]">
                  <button
                    type="button"
                    disabled={!storeUrl}
                    onClick={() => void handleCopyUrl()}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <GlobeIcon className="size-4 shrink-0 text-[#8E8E8E]" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-plex text-sm font-medium tracking-tight text-[#1A1A1A]">
                      {displayUrl ?? 'URL not available'}
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={!storeUrl}
                    aria-label="Copy URL"
                    className="size-8 shrink-0 text-[#8E8E8E] hover:bg-transparent hover:text-[#8E8E8E]"
                    onClick={() => void handleCopyUrl()}
                  >
                    {urlCopied ? (
                      <CheckIcon className="size-4 text-[#34C759]" aria-hidden="true" />
                    ) : (
                      <CopyIcon className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </DialogHeader>

              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[180px] overflow-hidden sm:h-[220px]"
                aria-hidden="true"
              >
                <LottieSvg
                  src={confettiAnimation}
                  autoplay
                  loop
                  className="h-full w-full"
                />
              </div>
            </div>

            <div className="relative z-10 border-t border-dashed border-black/50 opacity-50" aria-hidden="true" />

            <DialogFooter className="relative z-10 flex-col gap-2.5 px-5 py-5 sm:flex-col [&>button]:flex-none">
              <Button
                className={primaryButtonClass}
                loading={isMarkingLive}
                onClick={handleContinue}
              >
                Continue to next steps
                <ChevronRightIcon className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                className={secondaryButtonClass}
                disabled={!storeUrl}
                onClick={handleVisitSite}
              >
                Visit your site
                <img
                  src={externalArrow}
                  alt=""
                  aria-hidden="true"
                  className="mb-0.5 ml-0.5 size-3.5"
                />
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

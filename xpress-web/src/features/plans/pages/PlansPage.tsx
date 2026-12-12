import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeftIcon, CheckIcon, ChevronRightIcon, Loader2Icon, XIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getBaseDomain } from '@/lib/get-base-domain'
import { fetchSubscriptionState } from '@/features/sites/api/subscription.api'
import { fetchSites } from '@/features/sites/api/sites.api'
import {
  bootstrapPlansSession,
  readPlansUrlParams,
} from '../bootstrap-plans-session'
import {
  getDisplayFeatures,
  getDisplayMissingFeatures,
  getPlansForCountry,
  isBillingPlanId,
  YEARLY_MAX_OFF_PERCENT,
} from '../plans-data'

type BillingFrequency = 'monthly' | 'yearly'
type CheckoutStep = 'billing' | 'renewal'

const FeatureText = ({ text }: { text: string }) => {
  const parts = text.split(/(\*\*.*?\*\*)/)
  return (
    <span>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className="text-black">
              {part.slice(2, -2)}
            </strong>
          )
        }
        return <span key={i}>{part}</span>
      })}
    </span>
  )
}

export const PlansPage = () => {
  usePageTitle('Choose a plan')

  const [searchParams] = useSearchParams()
  const params = readPlansUrlParams(searchParams)

  const [sessionReady, setSessionReady] = useState(false)
  const [countryCode, setCountryCode] = useState<string | null>(
    params.countryCode || null,
  )
  const plans = useMemo(() => getPlansForCountry(countryCode), [countryCode])
  const defaultPlan = useMemo(
    () => plans.find((p) => p.id === 'lite') ?? plans[0],
    [plans],
  )

  const [selectedPlanId, setSelectedPlanId] = useState(defaultPlan.id)
  const [isLoading, setIsLoading] = useState(false)
  const [currentPlanId, setCurrentPlanId] = useState<string | null>(null)
  const [currentFrequency, setCurrentFrequency] =
    useState<BillingFrequency | null>(null)
  const [showCheckoutDrawer, setShowCheckoutDrawer] = useState(false)
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>('billing')
  const [billingFrequency, setBillingFrequency] =
    useState<BillingFrequency>('monthly')
  const hasUserSelectedPlan = useRef(false)

  const isWebsite = params.context === 'website'
  const isYearly = billingFrequency === 'yearly'
  const isBillingStep = checkoutStep === 'billing'
  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? defaultPlan,
    [selectedPlanId, defaultPlan, plans],
  )
  const selectedPriceLabel = isYearly
    ? selectedPlan.priceLabelYearly
    : selectedPlan.priceLabel
  const selectedPriceSuffix = isYearly ? '/yr' : '/mo'

  useEffect(() => {
    setSessionReady(bootstrapPlansSession(params))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot session bootstrap
  }, [])

  useEffect(() => {
    if (!sessionReady || !params.siteId) return

    let cancelled = false
    const loadCountry = async () => {
      try {
        const sites = await fetchSites()
        if (cancelled) return
        const site = sites.find((s) => s.siteId === params.siteId)
        if (site?.countryCode) setCountryCode(site.countryCode)
      } catch {
        // Keep the country passed on the URL.
      }
    }

    void loadCountry()
    return () => {
      cancelled = true
    }
  }, [sessionReady, params.siteId])

  useEffect(() => {
    if (!sessionReady) return
    if (!params.mode || !params.siteId) return

    const fetchCurrentSubscription = async () => {
      try {
        const subscription = await fetchSubscriptionState(params.siteId)
        const notes = subscription.customer?.subscription?.notes
        const planId = notes?.plan ?? null
        const frequency = notes?.frequency

        if (!planId || !isBillingPlanId(planId)) return

        setCurrentPlanId(planId)
        if (frequency === 'monthly' || frequency === 'yearly') {
          setCurrentFrequency(frequency)
          setBillingFrequency(frequency)
        }

        if (hasUserSelectedPlan.current) return

        if (params.mode === 'renew') {
          setSelectedPlanId(planId)
        } else {
          setSelectedPlanId((prev) => {
            if (prev !== planId) return prev
            const next = ['lite', 'litePlus', 'pro'].find((id) => id !== planId)
            return next ?? prev
          })
        }
      } catch (error) {
        console.error('Error fetching current subscription:', error)
      }
    }

    void fetchCurrentSubscription()
  }, [sessionReady, params.mode, params.siteId])

  const openCheckoutDrawer = (step: CheckoutStep) => {
    setCheckoutStep(step)
    setShowCheckoutDrawer(true)
  }

  const handleStickyContinue = () => {
    if (billingFrequency === 'monthly') {
      openCheckoutDrawer('billing')
      return
    }
    openCheckoutDrawer('renewal')
  }

  const handleBillingContinue = () => {
    setCheckoutStep('renewal')
  }

  const handleRenewalBack = () => {
    setCheckoutStep('billing')
  }

  const handleCheckoutOpenChange = (open: boolean) => {
    setShowCheckoutDrawer(open)
    if (!open) {
      setCheckoutStep('billing')
    }
  }

  const handleContinue = (manualPay: boolean) => {
    setShowCheckoutDrawer(false)
    setCheckoutStep('billing')
    setIsLoading(true)

    if (!params.userId) {
      alert('User ID is required')
      setIsLoading(false)
      return
    }

    const siteParam = params.siteId
      ? `&siteId=${encodeURIComponent(params.siteId)}`
      : ''
    const url = `https://payments.${getBaseDomain()}/v2/subscribe?plan=${selectedPlan.id}&frequency=${billingFrequency}&redirectUri=${encodeURIComponent(params.redirectUri)}&userId=${params.userId}&manualPay=${manualPay}${siteParam}`

    window.location.href = url
  }

  return (
    <div className="min-h-svh bg-white text-neutral-900">
      {params.backUri ? (
        <button
          type="button"
          onClick={() => {
            window.location.href = params.backUri
          }}
          className="fixed left-3 top-3 z-40 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-black transition-colors hover:bg-neutral-100"
          aria-label="Go back"
        >
          <ArrowLeftIcon className="size-6" aria-hidden="true" />
        </button>
      ) : null}

      <header className="z-20 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-lg px-4 pb-3 pt-10 text-center lg:max-w-6xl">
          <h1 className="mb-2 font-[family-name:var(--font-bricolage-grotesque)] text-[22px] font-medium leading-relaxed lg:text-[28px]">
            Choose a plan to continue
          </h1>
          <p className="mx-auto mb-3 max-w-[280px] text-[13px] font-normal leading-relaxed text-[#5F5F5F] lg:max-w-md">
            Explore and choose a plan that works well for your business
          </p>
          <div className="mb-3">
            <p className="text-[13px] font-medium text-[#0A5DE2]">
              Zero hidden fees. GST included. No surprises!
            </p>
            <div className="mx-auto mt-1 h-0.5 w-10 rounded-full bg-[#0A5DE2]/40" />
          </div>
          <Tabs
            value={billingFrequency}
            onValueChange={(value) =>
              setBillingFrequency(value as BillingFrequency)
            }
            className="items-center"
          >
            <TabsList className="relative mx-auto grid h-12 w-full max-w-[300px] grid-cols-2 rounded-full p-1">
              <span
                aria-hidden="true"
                className={
                  'pointer-events-none absolute top-1 bottom-1 left-1 z-0 w-[calc(50%-4px)] rounded-full bg-white shadow-sm ' +
                  'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ' +
                  (billingFrequency === 'yearly'
                    ? 'translate-x-full'
                    : 'translate-x-0')
                }
              />
              <TabsTrigger
                value="monthly"
                className="z-10 rounded-full px-4 font-inter transition-colors duration-300 data-active:bg-transparent data-active:shadow-none"
              >
                Monthly
              </TabsTrigger>
              <TabsTrigger
                value="yearly"
                className="z-10 gap-1.5 rounded-full px-3 font-inter transition-colors duration-300 data-active:bg-transparent data-active:shadow-none"
              >
                Yearly
                <span className="relative inline-flex overflow-hidden rounded-full bg-[#2460E5] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_2px_rgba(36,96,229,0.35)]">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent"
                  />
                  <span className="relative z-10">
                    Up to {YEARLY_MAX_OFF_PERCENT}% off
                  </span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-2/5 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                    style={{
                      animation: 'yearly-off-shimmer 2.4s ease-in-out infinite',
                    }}
                  />
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 pb-28 pt-3 lg:max-w-6xl lg:pt-6">
        <div className="space-y-4 lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-5 lg:space-y-0 lg:pt-8">
          {plans.map((plan) => {
            const isSelected = selectedPlanId === plan.id
            const isCurrentPlan =
              currentPlanId === plan.id &&
              currentFrequency === billingFrequency
            const isDisabled =
              params.mode === 'change_plan' && isCurrentPlan
            const displayFeatures = getDisplayFeatures(plan, isWebsite)
            const displayMissing = getDisplayMissingFeatures(
              plan,
              isWebsite,
            )

            return (
              <div
                key={plan.id}
                className={
                  'relative mx-1 flex h-full w-full flex-col ' +
                  (isCurrentPlan ? ' z-10' : '') +
                  (plan.recommended ? ' z-[1]' : '')
                }
              >
                {isCurrentPlan ? (
                  <span className="absolute -top-2 left-4 z-20 inline-flex items-center rounded-[5px] bg-[#9B24E5] px-3 py-1 text-[13px] font-medium text-white">
                    Current plan
                  </span>
                ) : null}
                <div
                  role="group"
                  onClick={() => {
                    if (isDisabled) return
                    hasUserSelectedPlan.current = true
                    setSelectedPlanId(plan.id)
                  }}
                  className={
                    plan.recommended
                      ? 'relative flex h-full w-full flex-col overflow-hidden rounded-2xl border-2 bg-[#E8F0FF] p-1 pt-0 shadow-[0_12px_28px_rgba(36,96,229,0.14)] transition lg:-mt-8 lg:h-[calc(100%+2rem)] ' +
                        (isDisabled
                          ? 'pointer-events-none cursor-not-allowed border-neutral-200 opacity-60'
                          : isSelected
                            ? 'cursor-pointer border-[#2460E5]'
                            : 'cursor-pointer border-neutral-200 hover:border-neutral-300')
                      : 'relative flex h-full w-full flex-col overflow-hidden rounded-2xl border-2 bg-white transition ' +
                        (isDisabled
                          ? 'pointer-events-none cursor-not-allowed border-neutral-200 bg-neutral-50'
                          : isSelected
                            ? 'cursor-pointer border-[#2460E5] bg-[#F8FAFF]'
                            : 'cursor-pointer border-neutral-200 hover:border-neutral-300')
                  }
                >
                  {plan.recommended ? (
                    <div className="flex h-8 w-full shrink-0 items-center justify-center px-4">
                      <span className="font-inter text-[12px] font-medium text-[#2460E5]">
                        Recommended for you
                      </span>
                    </div>
                  ) : null}
                  <div
                    className={
                      'flex flex-1 flex-col px-6 pb-8 pt-6 ' +
                      (plan.recommended
                        ? 'rounded-[14px] bg-white shadow-sm' +
                          (isSelected ? ' bg-[#F8FAFF]' : '')
                        : '')
                    }
                    style={
                      isDisabled
                        ? { opacity: 0.4, filter: 'saturate(0.5)' }
                        : undefined
                    }
                  >
                    <div
                      className={`mb-2 flex items-start justify-between gap-3 ${isCurrentPlan ? 'mt-4' : ''}`}
                    >
                      <div className="flex-1">
                        <h2 className="mb-1 font-[family-name:var(--font-bricolage-grotesque)] text-[22px] font-medium">
                          {plan.title}
                        </h2>
                        <p className="mb-3 max-w-[200px] text-[13px] font-normal text-[#575757]">
                          {plan.subtitle}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {isYearly && plan.cutOffPriceLabelYearly ? (
                          <div className="mb-0.5 text-[15px] font-medium text-neutral-400 line-through">
                            {plan.cutOffPriceLabelYearly}
                          </div>
                        ) : null}
                        <div className="text-[28px] font-semibold">
                          {isYearly ? plan.priceLabelYearly : plan.priceLabel}
                        </div>
                        <div className="text-[12px] font-normal text-neutral-600">
                          {isYearly ? '/year' : '/month'}
                        </div>
                        {isYearly && plan.yearlyOffLabel ? (
                          <div className="mt-2 inline-flex items-center rounded-full bg-gradient-to-r from-[#12B76A] to-[#0E9F6E] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-[0_4px_12px_rgba(18,183,106,0.35)]">
                            {plan.yearlyOffLabel}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {displayFeatures.length > 0 ? (
                      <div className="mt-4">
                        <h3 className="mb-2 text-[13px] font-medium text-black">
                          What you&apos;ll get:
                        </h3>
                        <ul className="space-y-2">
                          {displayFeatures.map((feature, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-[13px] font-normal text-[#575757]"
                            >
                              <CheckIcon className="mt-0.5 size-4 shrink-0 text-[#2460E5]" />
                              <FeatureText text={feature} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {displayMissing.length > 0 ? (
                      <div className="mt-4">
                        <h3 className="mb-2 text-[13px] font-medium text-black">
                          What you&apos;ll miss:
                        </h3>
                        <ul className="space-y-2">
                          {displayMissing.map((feature, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-[13px] font-normal text-[#575757]"
                            >
                              <XIcon className="mt-0.5 size-4 shrink-0 text-neutral-400" />
                              <span>{feature}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <p className="mb-[100px] mt-4 text-center text-[11px] font-normal leading-relaxed text-neutral-500">
          All prices include tax.
        </p>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 bg-white/95 shadow-lg backdrop-blur">
        <div className="mb-1 border-t border-dashed border-black" />
        <div className="mx-auto max-w-lg px-4 py-4 lg:max-w-6xl">
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleStickyContinue}
              disabled={isLoading}
              className="relative inline-flex h-[55px] w-full max-w-md cursor-pointer items-center justify-center gap-3 rounded-xl bg-[#2460E5] px-5 text-base font-semibold text-white shadow-md transition-colors hover:bg-[#1d4fc0] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[#2460E5] disabled:active:scale-100 lg:max-w-sm"
            >
              {isLoading ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Loader2Icon className="size-5 animate-spin" />
                  Loading...
                </span>
              ) : (
                <>
                  <span className="text-center text-sm font-semibold">
                    Continue with {selectedPriceLabel}
                    {selectedPriceSuffix} plan
                  </span>
                  <ChevronRightIcon className="absolute right-5 size-4" />
                </>
              )}
            </button>
          </div>
          <div className="mt-2 text-center">
            <p className="text-[13px] font-medium text-black">
              Zero hidden fees. GST included. No surprises!
            </p>
          </div>
        </div>
      </div>

      <Sheet open={showCheckoutDrawer} onOpenChange={handleCheckoutOpenChange}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="mx-auto max-w-lg rounded-t-2xl bg-white"
        >
          {isBillingStep ? (
            <>
              <SheetHeader className="px-5 pb-0 pt-8 text-center">
                <SheetTitle className="mx-auto max-w-[280px] font-[family-name:var(--font-bricolage-grotesque)] text-[20px] font-medium leading-snug text-neutral-900">
                  Save more with Yearly Plans!
                </SheetTitle>
                <SheetDescription className="px-2 text-center text-[13px] leading-relaxed text-[#5F5F5F]">
                  You can switch to yearly billing before continuing with{' '}
                  {selectedPlan.title}.
                </SheetDescription>
              </SheetHeader>
              <div className="mb-2 mt-2 w-full border-t border-dashed border-neutral-300" />
              <div className="space-y-3 px-5 pb-6">
                <button
                  type="button"
                  onClick={() => setBillingFrequency('monthly')}
                  className={
                    'flex w-full items-center justify-start rounded-xl border-2 px-4 py-3 transition ' +
                    (billingFrequency === 'monthly'
                      ? 'border-[#326BE6] bg-[#F8FAFF]'
                      : 'border-neutral-200 bg-white hover:border-neutral-300')
                  }
                >
                  <div className="text-left">
                    <p className="font-inter text-base font-semibold text-neutral-900">
                      {selectedPlan.priceLabel}
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium text-neutral-600">
                      Billed every month
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingFrequency('yearly')}
                  className={
                    'flex w-full items-center justify-start rounded-xl border-2 px-4 py-3 transition ' +
                    (billingFrequency === 'yearly'
                      ? 'border-[#326BE6] bg-[#F8FAFF]'
                      : 'border-neutral-200 bg-white hover:border-neutral-300')
                  }
                >
                  <div className="text-left">
                    <div className="flex items-center justify-start gap-2">
                      {selectedPlan.cutOffPriceLabelYearly ? (
                        <p className="font-inter text-[12px] font-normal text-neutral-400 line-through">
                          {selectedPlan.cutOffPriceLabelYearly}
                        </p>
                      ) : null}
                      <p className="font-inter text-base font-semibold text-neutral-900">
                        {selectedPlan.priceLabelYearly}
                      </p>
                      {selectedPlan.yearlyOffLabel ? (
                        <span className="relative inline-flex overflow-hidden rounded-full bg-[#2460E5] px-1.5 py-0.5 font-inter text-[10px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_2px_rgba(36,96,229,0.35)]">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent"
                          />
                          <span className="relative z-10">
                            {selectedPlan.yearlyOffLabel}
                          </span>
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 w-2/5 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                            style={{
                              animation:
                                'yearly-off-shimmer 2.4s ease-in-out infinite',
                            }}
                          />
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[12px] font-medium text-neutral-600">
                      Billed once a year
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleBillingContinue}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-1 rounded-[12px] bg-[#2460E5] px-5 py-4 text-sm font-semibold text-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Continue</span>
                  <ChevronRightIcon className="size-3.5" />
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRenewalBack}
                className="absolute left-3 top-3 z-10 inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-black transition-colors hover:bg-neutral-100"
                aria-label="Back to billing period"
              >
                <ArrowLeftIcon className="size-5" aria-hidden="true" />
              </button>
              <SheetHeader className="px-5 pb-0 pt-8 text-center">
                <SheetTitle className="mx-auto mb-3 max-w-[280px] font-[family-name:var(--font-bricolage-grotesque)] text-[20px] font-medium leading-snug text-neutral-900">
                  Do you want to auto-renew every{' '}
                  {isYearly ? 'year' : 'month'}?
                </SheetTitle>
                <SheetDescription className="px-2 text-center text-[13px] leading-relaxed text-[#5F5F5F]">
                  Automatically renewing your subscription helps ensure your
                  site stays online without any downtime or service
                  interruptions. Your subscription will renew automatically
                  each {isYearly ? 'year' : 'month'} until you cancel.
                </SheetDescription>
              </SheetHeader>
              <div className="mb-2 mt-2 w-full border-t border-dashed border-neutral-300" />
              <div className="space-y-3 px-5 pb-6">
                <button
                  type="button"
                  onClick={() => handleContinue(false)}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-1 rounded-[12px] bg-black px-5 py-4 text-sm font-semibold text-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Yes, I want to auto-renew</span>
                  <ChevronRightIcon className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleContinue(true)}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-1 rounded-[12px] border border-neutral-300 bg-white px-5 py-4 text-sm font-semibold text-neutral-900 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>No, I&apos;ll pay manually</span>
                  <ChevronRightIcon className="size-3.5" />
                </button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

export default PlansPage

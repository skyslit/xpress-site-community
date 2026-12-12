import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  Loader2Icon,
  LogOutIcon,
  MessageCircleIcon,
} from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { PATHS, sitePath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/common/ErrorState'
import { Logo } from '@/components/common/Logo'
import { useLogout } from '@/features/auth/hooks/useAuthMutations'
import { useSession } from '@/features/auth/hooks/useSession'
import { BusinessNameStep } from '../components/create/BusinessNameStep'
import { BusinessCategoryStep } from '../components/create/BusinessCategoryStep'
import { HowHeardStep } from '../components/create/HowHeardStep'
import { StoreAddressStep } from '../components/create/StoreAddressStep'
import { SetupSkipLogoutModal } from '../components/create/SetupSkipLogoutModal'
import { useCanCreateSite } from '../hooks/useCanCreateSite'
import { useCreateStoreSite } from '../hooks/useSiteMutations'
import { useSites } from '../hooks/useSites'
import { sitesErrorMessage } from '../api/sites.messages'
import {
  CREATE_SITE_NOT_ALLOWED_MESSAGE,
  CREATE_SITE_NOT_ALLOWED_TITLE,
  OWNED_SITE_LIMIT_MESSAGE,
  OWNED_SITE_LIMIT_TITLE,
} from '../lib/site-creation-limits'
import { SUPPORT_WHATSAPP_URL } from '../lib/support'
import type {
  BusinessCategory,
  HowHeardAboutUs,
  StoreAddressFormValues,
} from '../api/sites.schemas'

export const CreateSiteSetupPage = () => {
  usePageTitle('Create New Site')
  const navigate = useNavigate()
  const { session } = useSession()
  const logout = useLogout()
  const { data: sites, isPending: sitesPending } = useSites()
  const isAdditionalSite = Boolean(sites?.length)
  const shouldAskHowHeard = !isAdditionalSite
  const stepCount = shouldAskHowHeard ? 4 : 3
  const { data: canCreate, isPending: canCreatePending, isError, refetch } = useCanCreateSite(
    !sitesPending,
  )

  const [step, setStep] = useState(1)
  const [companyName, setCompanyName] = useState('')
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory | null>(null)
  const [howHeardAboutUs, setHowHeardAboutUs] = useState<HowHeardAboutUs | null>(null)
  const [howHeardAboutUsDetail, setHowHeardAboutUsDetail] = useState('')
  const [addressDefaults, setAddressDefaults] = useState<Partial<StoreAddressFormValues>>({})
  const [error, setError] = useState<string | null>(null)
  const [showSkipModal, setShowSkipModal] = useState(false)

  const createStore = useCreateStoreSite()

  const handleCancel = () => {
    const historyIndex = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (historyIndex > 0) {
      navigate(-1)
      return
    }
    navigate(PATHS.root, { replace: true })
  }

  const handleBack = () => {
    if (step === 1) {
      if (isAdditionalSite) {
        handleCancel()
        return
      }
      setShowSkipModal(true)
      return
    }
    setStep((current) => current - 1)
  }

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        toast.success('Signed out')
      },
    })
  }

  const createStoreFromAddress = (
    values: StoreAddressFormValues,
    category: BusinessCategory,
    source: HowHeardAboutUs | null,
    sourceDetail: string,
  ) => {
    setError(null)

    createStore.mutate(
      {
        companyName,
        businessCategory: category,
        platform: 'web',
        deviceModel: null,
        storeAddress: {
          name: `${values.firstName} ${values.lastName}`.trim(),
          phone: values.phone,
          fullAddress: values.fullAddress,
          city: values.city,
          pincode: values.pincode,
          countryCode: values.countryCode,
        },
        ...(source
          ? {
              howHeardAboutUs: source,
              ...(source === 'other' ? { howHeardAboutUsDetail: sourceDetail.trim() } : {}),
            }
          : {}),
      },
      {
        onSuccess: (site) => {
          navigate(sitePath(site.slug), { replace: true })
        },
        onError: (cause) => {
          setError(sitesErrorMessage(cause, 'Failed to create your store. Please try again.'))
        },
      },
    )
  }

  const handleAddressSubmit = (values: StoreAddressFormValues, category: BusinessCategory) => {
    setAddressDefaults(values)
    setError(null)

    if (shouldAskHowHeard) {
      setStep(4)
      return
    }

    createStoreFromAddress(values, category, null, '')
  }

  const handleHowHeardContinue = () => {
    if (
      !businessCategory ||
      !addressDefaults.firstName ||
      !addressDefaults.lastName ||
      !addressDefaults.phone ||
      !addressDefaults.fullAddress ||
      !addressDefaults.city ||
      !addressDefaults.pincode ||
      !addressDefaults.countryCode
    ) {
      return
    }

    createStoreFromAddress(
      {
        firstName: addressDefaults.firstName,
        lastName: addressDefaults.lastName,
        phone: addressDefaults.phone,
        fullAddress: addressDefaults.fullAddress,
        city: addressDefaults.city,
        pincode: addressDefaults.pincode,
        countryCode: addressDefaults.countryCode,
      },
      businessCategory,
      howHeardAboutUs,
      howHeardAboutUsDetail,
    )
  }

  const isLoadingGate = sitesPending || canCreatePending || canCreate == null

  if (isLoadingGate) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-setup-canvas px-6" aria-busy="true">
        <div className="w-full max-w-md space-y-6">
          <Skeleton className="mx-auto h-1.5 w-full" />
          <Skeleton className="mx-auto h-4 w-24" />
          <Skeleton className="mx-auto h-8 w-64" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-setup-canvas px-6">
        <ErrorState
          title="Couldn't verify access"
          description="Check your connection and try again."
          onRetry={() => void refetch()}
        />
      </div>
    )
  }

  if (canCreate.canCreateSite === false) {
    const isOwnedLimit = canCreate.reason === 'owned_limit'
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-setup-canvas px-6 text-center">
        <ErrorState
          title={isOwnedLimit ? OWNED_SITE_LIMIT_TITLE : CREATE_SITE_NOT_ALLOWED_TITLE}
          description={isOwnedLimit ? OWNED_SITE_LIMIT_MESSAGE : CREATE_SITE_NOT_ALLOWED_MESSAGE}
        />
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="outline"
            onClick={() => window.open(SUPPORT_WHATSAPP_URL, '_blank', 'noopener,noreferrer')}
          >
            <MessageCircleIcon className="size-4" aria-hidden="true" />
            Contact us
          </Button>
          {isAdditionalSite ? (
            <Button variant="ghost" onClick={() => navigate(PATHS.sites)}>
              Back to My Sites
            </Button>
          ) : null}
        </div>
      </div>
    )
  }

  if (createStore.isPending) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-setup-canvas px-6 text-center">
        <Loader2Icon className="size-10 animate-spin text-setup-step" aria-hidden="true" />
        <p className="mt-6 text-lg font-medium text-foreground">Creating your store…</p>
        <p className="mt-2 text-sm text-muted-foreground">This may take a moment.</p>
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-setup-canvas">
      <SetupSkipLogoutModal open={showSkipModal} onClose={() => setShowSkipModal(false)} />

      <header className="flex shrink-0 items-center justify-between gap-4 px-4 pt-3 pb-2 sm:px-6 sm:pt-4">
        <Logo className="h-8 w-auto" />

        <div className="flex min-w-0 items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label="Account menu"
                className="font-bricolage max-w-[min(100%,18rem)] gap-1.5 px-2 text-base font-medium text-foreground"
              >
                <span className="truncate">{session?.email}</span>
                <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={handleLogout} disabled={logout.isPending}>
                <LogOutIcon aria-hidden="true" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col px-4 py-4 sm:px-6 sm:py-6">
        <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden rounded-[38px] border-[15px] border-setup-panel-border bg-setup-panel">
          <div className="relative shrink-0 px-6 pt-8 sm:px-10 sm:pt-10">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleBack}
              aria-label="Go back"
              className="absolute top-8 left-6 z-10 sm:top-10 sm:left-10"
            >
              <ChevronLeftIcon className="size-5" aria-hidden="true" />
            </Button>

            <nav aria-label="Setup progress">
              <div
                className="mx-auto h-1.5 w-40 overflow-hidden rounded-full bg-muted sm:w-48"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={stepCount}
                aria-valuenow={step}
                aria-labelledby="setup-step-label"
              >
                <div
                  className="h-full rounded-full bg-setup-step transition-[width] duration-300 ease-out"
                  style={{ width: `${(step / stepCount) * 100}%` }}
                />
              </div>
              <p
                id="setup-step-label"
                className="mt-3 text-center font-jakarta text-sm font-semibold text-setup-step"
              >
                Step {step} of {stepCount}
              </p>
            </nav>
          </div>

          <div className="mt-8 flex min-h-0 flex-1 flex-col sm:mt-10">
            {step === 1 && (
              <BusinessNameStep
                defaultValue={companyName}
                onSubmit={(name) => {
                  setCompanyName(name)
                  setStep(2)
                }}
              />
            )}
            {step === 2 && (
              <BusinessCategoryStep
                selectedCategory={businessCategory}
                onSelect={setBusinessCategory}
                onContinue={() => setStep(3)}
              />
            )}
            {step === 3 && businessCategory && (
              <StoreAddressStep
                defaultValues={addressDefaults}
                error={error}
                onSubmit={(values) => handleAddressSubmit(values, businessCategory)}
              />
            )}
            {shouldAskHowHeard && step === 4 && (
              <HowHeardStep
                selectedSource={howHeardAboutUs}
                otherDetail={howHeardAboutUsDetail}
                error={error}
                onSelect={(source) => {
                  setHowHeardAboutUs(source)
                  if (source !== 'other') {
                    setHowHeardAboutUsDetail('')
                  }
                }}
                onOtherDetailChange={setHowHeardAboutUsDetail}
                onContinue={handleHowHeardContinue}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default CreateSiteSetupPage

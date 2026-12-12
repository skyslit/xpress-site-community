import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  InfoIcon,
  MoreVerticalIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { FormBanner } from '@/components/common/FormBanner'
import { apiErrorMessage } from '@/lib/http/errors'
import { DomainRenewalAlert } from '@/features/sites/components/domains/DomainRenewalAlert'
import { useDomainPurchasePoll } from '@/features/sites/hooks/useDomainPurchasePoll'
import { useSitePayments } from '@/features/sites/hooks/useSitePayments'
import {
  getCnameHost,
  getDnsTargets,
  redirectToDomainCart,
} from '@/features/sites/lib/domain-redirect'
import {
  areAllCustomDomainsVerified,
  isCustomDomainVerified,
  type DomainVerifyResult,
} from '@/features/sites/lib/domain-verification'
import { isSiteOwner } from '@/features/sites/lib/site-capabilities'
import { getCurrentPlan } from '@/features/sites/lib/subscription-helpers'
import { getBaseDomain } from '@/lib/get-base-domain'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useAddCustomDomain,
  useDeleteCustomDomain,
  useUpdateSiteSlug,
  useVerifyDomains,
} from '../../hooks/useDomains'
import { PurchasedDomainsCard } from '../../components/settings/PurchasedDomainsCard'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const DomainsSection = () => {
  const { site, siteCountry } = useSiteDashboardContext()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { slug = '' } = useParams<{ slug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const canPurchaseDomains = siteCountry.isIndia

  const addDomain = useAddCustomDomain(site.siteId)
  const deleteDomain = useDeleteCustomDomain(site.siteId)
  const { mutateAsync: verifyDomainsAsync, isPending: isVerifying } =
    useVerifyDomains(site.siteId)
  const updateSlug = useUpdateSiteSlug(site.siteId)
  const {
    data: subscription,
    isPending: isSubscriptionPending,
    isActive,
    isProcessing,
    isOpening: isUpgradingPlan,
    paymentError,
    activateSite,
  } = useSitePayments(site)

  const domainsPath = siteSettingsPath(slug, 'domains')
  const domainsAbsolute = `${window.location.origin}${domainsPath}`
  const hasNoActivePlan = !isActive && !isProcessing
  const isRestricted =
    hasNoActivePlan || getCurrentPlan(subscription) === 'lite'
  const showUpgradePrompt =
    isSiteOwner(site.roles) && !isSubscriptionPending && isRestricted
  const disableDomainActions = isSubscriptionPending || isRestricted

  const domains = site.domains ?? []
  const primaryDomain = domains.find((d) => d.type === 'primary')
  const customDomains = domains.filter((d) => d.type === 'custom')

  const [verificationResults, setVerificationResults] = useState<
    DomainVerifyResult[]
  >([])
  const [verifyError, setVerifyError] = useState<unknown | null>(null)
  const [showAddOptions, setShowAddOptions] = useState(false)
  const [showConnectDialog, setShowConnectDialog] = useState(false)
  const [showDnsDialog, setShowDnsDialog] = useState(false)
  const [showSlugDialog, setShowSlugDialog] = useState(false)
  const [newDomain, setNewDomain] = useState('')
  const [viewingDomain, setViewingDomain] = useState('')
  const [slugInput, setSlugInput] = useState('')
  const [domainSuffix, setDomainSuffix] = useState(`.${getBaseDomain()}`)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<'cname' | 'a' | null>(null)

  usePageTitle(`Domains · ${site.name}`)

  const dnsTargets = getDnsTargets()
  const allVerified = areAllCustomDomainsVerified(
    customDomains,
    verificationResults,
  )

  const checkVerification = async (): Promise<DomainVerifyResult[] | null> => {
    try {
      const result = await verifyDomainsAsync()
      const results = result.results ?? []
      setVerificationResults(results)
      setVerifyError(null)
      return results
    } catch (err) {
      setVerificationResults([])
      setVerifyError(err)
      return null
    }
  }

  const checkVerificationRef = useRef(checkVerification)
  checkVerificationRef.current = checkVerification

  useEffect(() => {
    if (customDomains.length === 0) {
      setVerificationResults([])
      setVerifyError(null)
      return
    }
    void checkVerificationRef.current()
  }, [customDomains.length, site.siteId])

  useDomainPurchasePoll({
    siteId: site.siteId,
    customDomainCount: customDomains.length,
    searchParams,
    setSearchParams,
    queryClient,
    onPurchaseDetected: checkVerification,
  })

  useEffect(() => {
    if (primaryDomain?.domain) {
      const parts = primaryDomain.domain.split('.')
      if (parts.length > 1) {
        setSlugInput(parts[0])
        setDomainSuffix(`.${parts.slice(1).join('.')}`)
      }
    }
  }, [primaryDomain?.domain])

  const handleCopy = async (text: string, key: 'cname' | 'a') => {
    await navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 3000)
  }

  const handleBuyDomain = () => {
    setShowAddOptions(false)
    const purchaseReturn = `${domainsAbsolute}?domainPurchase=1`
    const result = redirectToDomainCart({
      siteId: site.siteId,
      returnTo: purchaseReturn,
    })
    if (!result.ok) {
      toast.error('Your session expired. Sign in again and retry.')
    }
  }

  const handleConnectDomain = async () => {
    const domain = newDomain.trim()
    if (!domain) {
      setError('Enter a domain name')
      return
    }

    setError(null)
    try {
      await addDomain.mutateAsync(domain)
      setShowConnectDialog(false)
      setNewDomain('')
      setViewingDomain(domain)
      setShowDnsDialog(true)
      void checkVerification()
      toast.success('Domain added. Configure DNS to finish setup.')
    } catch (cause) {
      setError(
        apiErrorMessage(cause, 'Failed to add domain. Please try again.'),
      )
    }
  }

  const handleVerify = async () => {
    const results = await checkVerification()
    if (results == null) return

    if (areAllCustomDomainsVerified(customDomains, results)) {
      toast.success('Domain verified successfully')
    } else {
      toast.message(
        'DNS records not verified yet. Check your settings and try again.',
      )
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteDomain.mutateAsync(deleteTarget)
      setDeleteTarget(null)
      void checkVerification()
      toast.success('Domain removed')
    } catch {
      toast.error('Failed to remove domain')
    }
  }

  const handleUpdateSlug = async () => {
    if (!slugInput.trim()) {
      setError('Domain name cannot be empty')
      return
    }

    setError(null)
    try {
      const result = await updateSlug.mutateAsync(slugInput.trim())
      if (!result.success) {
        setError('Failed to update domain')
        return
      }
      setShowSlugDialog(false)
      toast.success('Primary domain updated')
      if (result.slug && result.slug !== slug) {
        navigate(siteSettingsPath(result.slug, 'domains'), { replace: true })
      }
    } catch (cause: unknown) {
      setError(apiErrorMessage(cause, 'Failed to update domain'))
    }
  }

  const cnameHost = getCnameHost(viewingDomain)

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Domains' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Domains
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Manage your store URL and custom domains.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => setShowAddOptions(true)}
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              Add domain
            </Button>
          </div>
        </div>
        {canPurchaseDomains ? (
          <DomainRenewalAlert siteId={site.siteId} returnTo={domainsAbsolute} />
        ) : null}

        <SettingsCard title="Primary domain" divided={false}>
          <div className="flex items-center justify-between gap-3 px-4 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <GlobeIcon
                className="size-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {primaryDomain?.domain ?? 'No primary domain'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Your default Xpress Site address
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowSlugDialog(true)}
            >
              Edit
            </Button>
          </div>
        </SettingsCard>

        <SettingsCard title="Custom domains" divided={false}>
          {customDomains.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              No custom domains connected yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {customDomains.map((entry) => {
                const statusLabel =
                  verifyError != null
                    ? 'Status unavailable'
                    : isCustomDomainVerified(entry.domain, verificationResults)
                      ? 'Verified'
                      : 'Pending DNS verification'
                return (
                  <li
                    key={entry.domain}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {entry.domain}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {statusLabel}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${entry.domain}`}
                        >
                          <MoreVerticalIcon className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            setViewingDomain(entry.domain)
                            setShowDnsDialog(true)
                          }}
                        >
                          View Instructions
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setDeleteTarget(entry.domain)}
                        >
                          <Trash2Icon className="size-4" />
                          Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                )
              })}
            </ul>
          )}

          {customDomains.length > 0 ? (
            verifyError != null ? (
              <div className="border-t border-border">
                <ErrorState
                  title="Couldn't verify domains"
                  description={apiErrorMessage(
                    verifyError,
                    'Check your connection and try again.',
                  )}
                  onRetry={() => void checkVerification()}
                />
              </div>
            ) : (
              <div className="border-t border-border px-4 py-3">
                <Button
                  variant="outline"
                  size="sm"
                  loading={isVerifying}
                  onClick={() => void handleVerify()}
                >
                  {allVerified ? 'Re-check verification' : 'Verify DNS'}
                </Button>
              </div>
            )
          ) : null}
        </SettingsCard>

        {canPurchaseDomains ? (
          <PurchasedDomainsCard siteId={site.siteId} />
        ) : null}

        <Dialog open={showAddOptions} onOpenChange={setShowAddOptions}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Add a domain</DialogTitle>
              <DialogDescription>
                {canPurchaseDomains
                  ? 'Buy a new domain or connect one you already own.'
                  : 'Connect a domain you already own.'}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              {canPurchaseDomains ? (
                <Button
                  disabled={disableDomainActions}
                  onClick={handleBuyDomain}
                >
                  Buy a new domain
                </Button>
              ) : null}
              <Button
                variant="outline"
                disabled={disableDomainActions}
                onClick={() => {
                  setShowAddOptions(false)
                  setShowConnectDialog(true)
                }}
              >
                Connect existing domain
              </Button>
              {showUpgradePrompt ? (
                <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
                  <div className="flex items-start gap-2">
                    <InfoIcon
                      className="mt-0.5 size-4 shrink-0 text-action"
                      aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">
                      {hasNoActivePlan
                        ? canPurchaseDomains
                          ? 'Activate this site to buy or connect a custom domain.'
                          : 'Activate this site to connect a custom domain.'
                        : canPurchaseDomains
                          ? 'Upgrade your plan to buy or connect a custom domain.'
                          : 'Upgrade your plan to connect a custom domain.'}
                    </p>
                  </div>
                  <Button
                    className="w-full"
                    loading={isUpgradingPlan}
                    onClick={() => void activateSite(domainsPath)}
                  >
                    {hasNoActivePlan ? 'Subscribe' : 'Upgrade Plan'}
                  </Button>
                  {paymentError ? <FormBanner message={paymentError} /> : null}
                </div>
              ) : null}
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={showConnectDialog} onOpenChange={setShowConnectDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Connect existing domain</DialogTitle>
              <DialogDescription>
                Enter the domain you want to connect to your store.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="custom-domain">Domain</Label>
              <Input
                id="custom-domain"
                placeholder="www.example.com"
                value={newDomain}
                onChange={(e) => {
                  setNewDomain(e.target.value)
                  setError(null)
                }}
              />
              {error && <FormBanner message={error} />}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowConnectDialog(false)}
              >
                Cancel
              </Button>
              <Button
                loading={addDomain.isPending}
                onClick={() => void handleConnectDomain()}
              >
                Continue
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={showDnsDialog} onOpenChange={setShowDnsDialog}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>Verify your domain</DialogTitle>
              <DialogDescription>
                Follow the below steps to verify your domain:
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 text-sm">
              <div className="space-y-2">
                <Label htmlFor="dns-domain-input">Domain Name</Label>
                <Input
                  id="dns-domain-input"
                  value={viewingDomain}
                  readOnly
                  className="bg-muted"
                />
              </div>

              <div className="space-y-6">
                <div className="flex items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-sm text-foreground">
                    1
                  </span>
                  <p className="pt-1 font-semibold text-foreground">
                    Log in to your domain provider
                    <span className="mt-0.5 block font-normal text-muted-foreground">
                      (e.g., GoDaddy, Namecheap, Google Domains)
                    </span>
                  </p>
                </div>

                <div className="flex items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-sm text-foreground">
                    2
                  </span>
                  <p className="pt-1 font-semibold text-foreground">
                    Find your DNS settings
                    <span className="mt-0.5 block font-normal text-muted-foreground">
                      Look for{' '}
                      <span className="font-medium text-foreground">
                        DNS Records
                      </span>{' '}
                      or{' '}
                      <span className="font-medium text-foreground">
                        Manage DNS
                      </span>{' '}
                      in your provider dashboard.
                    </span>
                  </p>
                </div>

                <div>
                  <div className="flex items-start gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-sm text-foreground">
                      3
                    </span>
                    <p className="pt-1 font-semibold text-foreground">
                      Add / Update the following records:
                    </p>
                  </div>

                  <div className="mt-4 overflow-x-auto rounded-xl border border-border">
                    <table className="w-full min-w-[20rem] text-left">
                      <thead className="bg-muted text-xs font-medium text-foreground">
                        <tr>
                          <th className="px-2.5 py-3 font-medium">Type</th>
                          <th className="px-2.5 py-3 font-medium">Name/Host</th>
                          <th className="px-2.5 py-3 font-medium">Points to</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-t border-border">
                          <td className="px-2.5 py-3 text-[13px] font-medium text-foreground">
                            CNAME
                          </td>
                          <td className="px-2.5 py-3 text-[13px] font-medium text-foreground">
                            {cnameHost}
                          </td>
                          <td className="px-2.5 py-3">
                            <div className="flex min-w-0 items-center justify-between gap-2">
                              <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1.5 text-[13px] text-muted-foreground">
                                {dnsTargets.cnameTarget}
                              </code>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className="shrink-0"
                                aria-label="Copy CNAME value"
                                onClick={() =>
                                  void handleCopy(
                                    dnsTargets.cnameTarget,
                                    'cname',
                                  )
                                }
                              >
                                {copiedKey === 'cname' ? (
                                  <CheckIcon
                                    className="size-4 text-green-600"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CopyIcon
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                        {cnameHost === 'www' ? (
                          <tr className="border-t border-border">
                            <td className="px-2.5 py-3 text-[13px] font-medium text-foreground">
                              A
                            </td>
                            <td className="px-2.5 py-3 text-[13px] font-medium text-foreground">
                              @
                            </td>
                            <td className="px-2.5 py-3">
                              <div className="flex min-w-0 items-center justify-between gap-2">
                                <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1.5 text-[13px] text-muted-foreground">
                                  {dnsTargets.aRecordIp}
                                </code>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="shrink-0"
                                  aria-label="Copy A record value"
                                  onClick={() =>
                                    void handleCopy(dnsTargets.aRecordIp, 'a')
                                  }
                                >
                                  {copiedKey === 'a' ? (
                                    <CheckIcon
                                      className="size-4 text-green-600"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <CopyIcon
                                      className="size-4"
                                      aria-hidden="true"
                                    />
                                  )}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-foreground">
                <span className="font-semibold">Tip:</span> It may take a few
                minutes to 48 hours for changes to take effect. If you&apos;re
                stuck, your domain provider&apos;s support can guide you — just
                share the records above.
              </p>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowDnsDialog(false)}>
                Close
              </Button>
              <Button loading={isVerifying} onClick={() => void handleVerify()}>
                Verify DNS
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={showSlugDialog} onOpenChange={setShowSlugDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Edit primary domain</DialogTitle>
              <DialogDescription>
                Change your store&apos;s Xpress Site address.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-2">
                <Label htmlFor="slug-input">Store name</Label>
                <Input
                  id="slug-input"
                  value={slugInput}
                  onChange={(e) => {
                    setSlugInput(e.target.value)
                    setError(null)
                  }}
                />
              </div>
              <span className="pb-2 text-sm text-muted-foreground">
                {domainSuffix}
              </span>
            </div>
            {error && <FormBanner message={error} />}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowSlugDialog(false)}
              >
                Cancel
              </Button>
              <Button
                loading={updateSlug.isPending}
                onClick={() => void handleUpdateSlug()}
              >
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Remove this domain?"
          description={`${deleteTarget} will be disconnected from your store.`}
          confirmLabel="Remove"
          variant="destructive"
          loading={deleteDomain.isPending}
          onConfirm={() => void handleDelete()}
        />
      </div>
    </div>
  )
}

export default DomainsSection

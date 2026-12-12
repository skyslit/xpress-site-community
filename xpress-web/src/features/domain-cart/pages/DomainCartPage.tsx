import { useEffect, useState, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeftIcon, Loader2Icon, SearchIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { searchDomains } from '../api/domains.api'
import {
  bootstrapDomainCartSession,
  readDomainCartUrlParams,
} from '../bootstrap-domain-cart-session'
import { PurchaseWizard } from '../components/PurchaseWizard'
import {
  convertDomainToUI,
  formatPrice,
  getRenewalText,
} from '../lib/domain-ui'
import type { DomainResultUI } from '../types'

type SearchResult = {
  searchedDomain: DomainResultUI
  similarDomains: DomainResultUI[]
}

const DomainCartPage = () => {
  usePageTitle('Domain Search')

  const [searchParams] = useSearchParams()
  const params = readDomainCartUrlParams(searchParams)

  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedDomain, setSelectedDomain] = useState<DomainResultUI | null>(
    null,
  )

  const hasSiteId = Boolean(params.siteId)

  useEffect(() => {
    bootstrapDomainCartSession(params)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot
  }, [])

  const handleSearch = async () => {
    if (!searchQuery.trim()) return

    setIsSearching(true)
    setError(null)
    try {
      const data = await searchDomains(
        searchQuery.trim(),
        params.siteId || null,
      )
      setSearchResult({
        searchedDomain: convertDomainToUI(data.preferredDomain),
        similarDomains: data.otherVariations.map(convertDomainToUI),
      })
    } catch (searchError) {
      console.error('Search failed:', searchError)
      setError(
        searchError instanceof Error
          ? searchError.message
          : 'Failed to search domains. Please try again.',
      )
    } finally {
      setIsSearching(false)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      void handleSearch()
    }
  }

  const handleBuyNow = (domain: DomainResultUI) => {
    if (!hasSiteId || domain.isPremium) return
    setSelectedDomain(domain)
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setSelectedDomain(null)
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="relative px-4 py-4">
          {params.backUri ? (
            <button
              type="button"
              onClick={() => {
                window.location.href = params.backUri
              }}
              className="absolute left-2 top-1/2 z-10 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
              aria-label="Go back"
            >
              <ArrowLeftIcon className="size-6" />
            </button>
          ) : null}
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-bold text-foreground">
              Xpress Domain Search
            </h1>
            <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
              BETA
            </span>
          </div>
          <p className="mt-1 text-center text-sm text-muted-foreground">
            Find and buy your perfect domain
          </p>
        </div>
      </header>

      <div className="bg-background p-4">
        <div className="relative">
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search domain name (e.g., mywebsite)"
            className="h-12 pr-24"
            disabled={isSearching}
          />
          <Button
            type="button"
            size="sm"
            className="absolute right-2 top-1/2 -translate-y-1/2"
            disabled={isSearching || !searchQuery.trim()}
            onClick={() => void handleSearch()}
          >
            {isSearching ? 'Searching...' : 'Search'}
          </Button>
        </div>
      </div>

      {!hasSiteId ? (
        <div className="px-4 py-4">
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
            <h3 className="text-sm font-medium text-yellow-800">
              Domain Search Only
            </h3>
            <p className="mt-1 text-sm text-yellow-700">
              You can search for domain availability here, but to purchase a
              domain, please access this page from inside a website.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="px-4 py-4">
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <h3 className="text-sm font-medium text-red-800">Search Error</h3>
            <p className="mt-1 text-sm text-red-700">{error}</p>
          </div>
        </div>
      ) : null}

      {searchResult ? (
        <div className="space-y-6 px-4 pb-8">
          <DomainCard
            title="Search Result"
            domain={searchResult.searchedDomain}
            hasSiteId={hasSiteId}
            prominent
            onBuy={handleBuyNow}
          />

          <section className="rounded-lg border bg-background p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-semibold">Similar Domains</h2>
            <div className="space-y-3">
              {searchResult.similarDomains.map((domain) => (
                <DomainCard
                  key={domain.name}
                  domain={domain}
                  hasSiteId={hasSiteId}
                  onBuy={handleBuyNow}
                />
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {!searchResult && !isSearching && !error ? (
        <div className="px-4 py-12 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-muted">
            <SearchIcon className="size-8 text-muted-foreground" />
          </div>
          <h3 className="mb-2 text-lg font-medium">Search for domains</h3>
          <p className="text-sm text-muted-foreground">
            Enter a domain name above to see availability and pricing
          </p>
        </div>
      ) : null}

      {isSearching ? (
        <div className="px-4 py-12 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-blue-100">
            <Loader2Icon className="size-6 animate-spin text-blue-600" />
          </div>
          <h3 className="mb-2 text-lg font-medium">Searching domains...</h3>
          <p className="text-sm text-muted-foreground">
            Please wait while we check availability
          </p>
        </div>
      ) : null}

      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          if (!open) handleCloseModal()
        }}
      >
        <DialogContent
          className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:w-full sm:max-w-3xl lg:max-w-2xl"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>
              Domain Registration: {selectedDomain?.name ?? ''}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Complete registration, email verification, and order review for
              this domain.
            </DialogDescription>
          </DialogHeader>
          {selectedDomain ? (
            <PurchaseWizard
              domain={selectedDomain}
              siteId={params.siteId}
              redirectUri={params.redirectUri}
              onCancel={handleCloseModal}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

const DomainCard = ({
  title,
  domain,
  hasSiteId,
  onBuy,
  prominent = false,
}: {
  title?: string
  domain: DomainResultUI
  hasSiteId: boolean
  onBuy: (domain: DomainResultUI) => void
  prominent?: boolean
}) => (
  <section
    className={cn(
      prominent
        ? 'rounded-lg border bg-background p-4 shadow-sm'
        : 'rounded-lg bg-muted/50 p-3',
    )}
  >
    {title ? <h2 className="mb-3 text-lg font-semibold">{title}</h2> : null}
    <div className={cn(prominent && 'rounded-lg bg-muted/50 p-3')}>
      <div className="mb-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'break-words font-medium text-foreground',
              prominent ? 'text-lg' : 'text-base',
            )}
          >
            {domain.name}
          </span>
          {domain.isPremium ? (
            <span className="shrink-0 rounded-full bg-yellow-100 px-2 py-1 text-xs font-medium text-yellow-800">
              Premium
            </span>
          ) : null}
        </div>
        <p
          className={cn(
            'text-sm font-medium',
            domain.available ? 'text-green-600' : 'text-red-600',
          )}
        >
          {domain.available ? 'Available' : 'Taken'}
        </p>
      </div>

      {domain.available ? (
        <div className="mb-3">
          <p
            className={cn(
              'font-bold text-foreground',
              prominent ? 'text-lg' : 'text-base',
            )}
          >
            {domain.needPayment
              ? formatPrice(domain.price, domain.currency)
              : 'Free'}
          </p>
          <p className="text-xs text-muted-foreground">
            {domain.needPayment
              ? 'registration (includes all tax + fees)'
              : 'registration'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {getRenewalText(domain)}
          </p>
        </div>
      ) : (
        <div className="py-2 text-center">
          <p className="text-sm text-muted-foreground">Domain not available</p>
        </div>
      )}

      {domain.available ? (
        <div className="mt-3">
          {domain.isPremium ? (
            <div className="w-full rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-2 text-center">
              <p className="text-sm font-medium text-yellow-800">
                {prominent
                  ? 'Premium domain - Not available through Xpress platform'
                  : 'Premium - Not sold here'}
              </p>
              {prominent ? (
                <p className="mt-1 text-xs text-yellow-600">
                  This domain is available but requires purchase through other
                  registrars
                </p>
              ) : null}
            </div>
          ) : (
            <Button
              type="button"
              className={cn(
                'w-full',
                !hasSiteId && 'cursor-not-allowed opacity-60',
                hasSiteId &&
                  !domain.needPayment &&
                  'bg-green-600 hover:bg-green-700',
              )}
              disabled={!hasSiteId}
              onClick={() => onBuy(domain)}
            >
              {domain.needPayment ? 'Buy Now' : 'Get for free'}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  </section>
)

export default DomainCartPage

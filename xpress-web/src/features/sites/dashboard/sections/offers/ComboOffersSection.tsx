import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { PlusIcon, SearchIcon, TagIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteOffersPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  listStoreOffers,
  offerProductsAllAvailable,
  offerProductsUnavailableLabel,
  type StoreOffer,
} from '@/features/sites/api/store-offers.api'
import {
  formatOfferRupee,
  offerExpiresLabel,
  offerImageUrl,
  offerSoldLabel,
  offerStatusLabel,
} from '@/features/sites/lib/offer-format'
import { offerStatusTone } from '@/features/sites/lib/offer-status'
import { apiErrorMessage } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

const PAGE_SIZE = 20

type StatusTab = 'active' | 'inactive'

const ComboOffersSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId
  const [statusTab, setStatusTab] = useState<StatusTab>('active')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [accumulated, setAccumulated] = useState<StoreOffer[]>([])

  usePageTitle(`Combo Offers · ${site.name}`)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  const offersQuery = useQuery({
    queryKey: queryKeys.storeOffers.list(
      siteId,
      page,
      PAGE_SIZE,
      debouncedSearch,
      'combo',
    ),
    queryFn: () =>
      listStoreOffers(siteId, page, PAGE_SIZE, debouncedSearch, 'combo'),
    placeholderData: keepPreviousData,
  })

  useEffect(() => {
    const list = offersQuery.data?.offers
    if (!list) return
    setAccumulated((prev) => {
      if (page === 1) return list
      const ids = new Set(prev.map((o) => o._id))
      return [...prev, ...list.filter((o) => !ids.has(o._id))]
    })
  }, [offersQuery.data?.offers, page])

  const filtered = accumulated.filter((offer) => {
    const tone = offerStatusTone(offer)
    const productsOk = offerProductsAllAvailable(offer)
    const scheduleInactive = tone === 'expired' || tone === 'disabled'
    const scheduleActive = tone === 'active' || tone === 'upcoming'
    if (statusTab === 'inactive') {
      return scheduleInactive || !productsOk
    }
    return scheduleActive && productsOk
  })

  const hasMore = offersQuery.data?.pagination?.hasNextPage === true

  const isInitialLoad =
    offersQuery.isPending && page === 1 && accumulated.length === 0
  const isListingRefreshing =
    offersQuery.isFetching && page === 1 && !isInitialLoad

  if (isInitialLoad) {
    return <ScreenLoader label="Loading combo offers" />
  }

  if (offersQuery.isError && accumulated.length === 0) {
    return (
      <ErrorState
        title="Couldn't load combo offers"
        description={apiErrorMessage(
          offersQuery.error,
          'Check your connection and try again.',
        )}
        onRetry={() => void offersQuery.refetch()}
      />
    )
  }

  return (
    <div className="-mx-6 -mt-6 -mb-16 flex min-h-full flex-1 flex-col bg-page-canvas px-6 pt-6 pb-16 dark:bg-background">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Offers', href: siteOffersPath(slug) },
            { label: 'Combo Offers' },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Combo Offers
            </h1>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              className="cursor-pointer gap-1.5"
              onClick={() => navigate(siteOffersPath(slug, 'combos/new'))}
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              New
            </Button>
          </div>
        </div>

        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search combos..."
            className="pl-9"
          />
        </div>

        <div className="flex gap-2">
          {(
            [
              { key: 'active', label: 'Active Offers' },
              { key: 'inactive', label: 'Inactive' },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.key}
              type="button"
              size="sm"
              variant={statusTab === tab.key ? 'default' : 'secondary'}
              onClick={() => setStatusTab(tab.key)}
              className={cn(
                'rounded-full px-4 hover:opacity-80',
                statusTab === tab.key
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground',
              )}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <div
          className={cn(
            'flex flex-col gap-3 transition-opacity',
            isListingRefreshing && 'opacity-60',
          )}
          aria-busy={isListingRefreshing}
        >
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-background px-6 py-12 text-center">
              <TagIcon className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="text-sm font-medium">
                {debouncedSearch.trim()
                  ? 'No matching combo offers'
                  : statusTab === 'active'
                    ? 'No active combo offers'
                    : 'No inactive combo offers'}
              </p>
              {statusTab === 'active' && !debouncedSearch.trim() ? (
                <Button
                  type="button"
                  className="mt-4"
                  onClick={() => navigate(siteOffersPath(slug, 'combos/new'))}
                >
                  Create combo offer
                </Button>
              ) : null}
            </div>
          ) : (
            filtered.map((offer) => (
              <ComboRow
                key={offer._id}
                offer={offer}
                siteId={siteId}
                showSold={statusTab === 'active'}
                onClick={() =>
                  navigate(siteOffersPath(slug, `combos/${offer._id}`))
                }
              />
            ))
          )}
        </div>

        {hasMore ? (
          <Button
            type="button"
            variant="outline"
            className="self-center"
            disabled={offersQuery.isFetching}
            onClick={() => setPage((p) => p + 1)}
          >
            {offersQuery.isFetching ? 'Loading…' : 'Load more'}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function ComboRow({
  offer,
  siteId,
  showSold,
  onClick,
}: {
  offer: StoreOffer
  siteId: string
  showSold: boolean
  onClick: () => void
}) {
  const { currencySymbol } = useSiteDashboardContext()
  const tone = offerStatusTone(offer)
  const productsUnavailableLabel = offerProductsUnavailableLabel(offer)
  const inactive =
    tone === 'expired' || tone === 'disabled' || productsUnavailableLabel != null
  const count = offer.products.length
  const expires =
    !productsUnavailableLabel && tone === 'active'
      ? offerExpiresLabel(offer)
      : null
  const statusLabel = productsUnavailableLabel ?? offerStatusLabel(offer)
  const statusDotColor = productsUnavailableLabel
    ? '#FF3B30'
    : tone === 'active'
      ? '#22C55E'
      : tone === 'upcoming'
        ? '#F59E0B'
        : tone === 'expired'
          ? '#FF3B30'
          : '#8E8E93'
  const photos = offer.products.slice(0, 3)

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex gap-3 rounded-xl border bg-background p-3 text-left transition hover:border-primary/40"
    >
      <div
        className={cn(
          'grid size-20 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-lg bg-muted',
          inactive && 'opacity-50',
        )}
      >
        {photos.length === 0 ? (
          <div className="col-span-2 flex items-center justify-center">
            <TagIcon className="size-5 text-muted-foreground" />
          </div>
        ) : photos.length === 1 ? (
          <Thumb
            siteId={siteId}
            image={photos[0].image}
            className="col-span-2"
          />
        ) : (
          <>
            <Thumb siteId={siteId} image={photos[0].image} />
            <div className="grid grid-rows-2 gap-0.5">
              <Thumb siteId={siteId} image={photos[1]?.image} />
              <Thumb
                siteId={siteId}
                image={photos[2]?.image}
                overlay={
                  offer.products.length > 3
                    ? `${offer.products.length - 3}+`
                    : undefined
                }
              />
            </div>
          </>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="line-clamp-2 text-sm font-semibold">{offer.name}</p>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">
            {count} item{count === 1 ? '' : '(s)'}
          </span>
          {' @ '}
          {formatOfferRupee(offer.comboPrice, currencySymbol)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex max-w-full min-w-0 items-center border border-[#E5E7EB] bg-white"
            style={{
              gap: 6,
              borderRadius: 14,
              paddingLeft: 10,
              paddingRight: 10,
              paddingTop: 4,
              paddingBottom: 4,
            }}
          >
            <span
              aria-hidden="true"
              className="shrink-0"
              style={{
                display: 'block',
                width: 7,
                height: 7,
                borderRadius: 9999,
                backgroundColor: statusDotColor,
                flexShrink: 0,
              }}
            />
            <span
              className={cn(
                'min-w-0 truncate text-[12px]',
                productsUnavailableLabel ? 'text-[#D33737]' : 'text-[#111827]',
              )}
              style={{
                fontFamily: 'var(--font-inter)',
                fontWeight: 600,
                lineHeight: '16px',
              }}
            >
              {statusLabel}
            </span>
            {expires ? (
              <span
                className="min-w-0 truncate text-[12px] text-[#D33737]"
                style={{
                  fontFamily: 'var(--font-inter)',
                  fontWeight: 600,
                  lineHeight: '16px',
                  marginLeft: 4,
                }}
              >
                {expires}
              </span>
            ) : null}
          </span>
          {showSold ? (
            <span
              className="inline-flex shrink-0 items-center border border-[#EAEAEA] bg-white text-[11px] text-[#4E4E4E]"
              style={{
                gap: 3,
                paddingLeft: 8,
                paddingRight: 8,
                paddingTop: 3,
                paddingBottom: 3,
                borderRadius: 6,
                fontFamily: 'var(--font-inter)',
                fontWeight: 500,
                lineHeight: '14px',
              }}
            >
              {offerSoldLabel(offer)}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  )
}

function Thumb({
  siteId,
  image,
  className,
  overlay,
}: {
  siteId: string
  image?: string | null
  className?: string
  overlay?: string
}) {
  const url = offerImageUrl(siteId, image)
  return (
    <div className={cn('relative min-h-0 overflow-hidden bg-muted', className)}>
      {url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center">
          <TagIcon className="size-3 text-muted-foreground" />
        </div>
      )}
      {overlay ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-[10px] font-semibold text-white">
          {overlay}
        </div>
      ) : null}
    </div>
  )
}

export default ComboOffersSection

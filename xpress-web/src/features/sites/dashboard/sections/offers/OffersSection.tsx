import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { PlusIcon, SearchIcon, TagIcon } from 'lucide-react'
import ticketOutlineIcon from '@/assets/icons/ticket-outline.svg'
import shoppingIcon from '@/assets/images/shopping-icon.png'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  discountCouponsListPath,
  siteOffersPath,
  siteSettingsPath,
} from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  listStoreOffers,
  offerProductsAllAvailable,
  type StoreOffer,
} from '@/features/sites/api/store-offers.api'
import { fetchCoupons } from '@/features/sites/api/discount-coupons.api'
import {
  formatDiscountHeadline,
  type StoreCoupon,
} from '@/features/sites/lib/discount-coupons'
import { beforeTaxComboTotals } from '@/features/sites/lib/offer-combo-price'
import {
  formatOfferRupee,
  offerExpiresLabel,
  offerImageUrl,
  offerSoldLabel,
  offerUnitsLeftLabel,
} from '@/features/sites/lib/offer-format'
import { offerStatusTone } from '@/features/sites/lib/offer-status'
import { apiErrorMessage } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'
import { ItemCountRibbon } from '../../components/offers/ItemCountRibbon'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

const OffersSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  usePageTitle(`Offers · ${site.name}`)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400)
    return () => clearTimeout(t)
  }, [search])

  const offersQuery = useQuery({
    queryKey: queryKeys.storeOffers.list(siteId, 1, 20, debouncedSearch, ''),
    queryFn: () => listStoreOffers(siteId, 1, 20, debouncedSearch),
    placeholderData: keepPreviousData,
  })
  const couponsQuery = useQuery({
    queryKey: queryKeys.coupons.all(siteId),
    queryFn: () => fetchCoupons(siteId),
  })

  const activeCombos = (offersQuery.data?.offers ?? []).filter(
    (offer) =>
      offer.type === 'combo' &&
      offerStatusTone(offer) === 'active' &&
      offerProductsAllAvailable(offer),
  )

  const recentCoupons = [...(couponsQuery.data ?? [])]
    .sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0
      return bTime - aTime
    })
    .slice(0, 10)

  const isInitialLoad = offersQuery.isPending && !offersQuery.data
  const isListingRefreshing = offersQuery.isFetching && !isInitialLoad

  if (isInitialLoad) {
    return <ScreenLoader label="Loading offers" />
  }

  if (offersQuery.isError && !offersQuery.data) {
    return (
      <ErrorState
        title="Couldn't load offers"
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
      <div className="page-width mb-[100px] flex flex-col space-y-8 pt-4 max-md:space-y-6 lg:mb-[200px]">
        <PageHeader
          title="Offers"
          description="Combo offers and discount coupons for your store."
          className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
          actions={
            <Button
              type="button"
              onClick={() => navigate(siteOffersPath(slug, 'combos/new'))}
            >
              <PlusIcon className="size-4" />
              New<span className="hidden sm:inline"> combo offer</span>
            </Button>
          }
        />

        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search offers..."
            className="pl-9"
          />
        </div>

        <section
          className={cn(
            'flex flex-col gap-4 transition-opacity',
            isListingRefreshing && 'opacity-60',
          )}
          aria-busy={isListingRefreshing}
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="font-bricolage text-base font-medium text-foreground">
              Active Combos
            </h2>
            {activeCombos.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-full border-border bg-card px-4 font-plex text-sm font-normal shadow-none hover:bg-muted"
                onClick={() => navigate(siteOffersPath(slug, 'combos'))}
              >
                View all
              </Button>
            ) : null}
          </div>

          {activeCombos.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-background px-6 py-10 text-center">
              <TagIcon className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="text-sm font-medium">
                {debouncedSearch.trim()
                  ? 'No matching combo offers'
                  : 'No active combo offers'}
              </p>
              {!debouncedSearch.trim() ? (
                <>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Create a combo to sell products together at a special price.
                  </p>
                  <Button
                    type="button"
                    className="mt-4"
                    onClick={() => navigate(siteOffersPath(slug, 'combos/new'))}
                  >
                    Create combo offer
                  </Button>
                </>
              ) : null}
            </div>
          ) : (
            <div className="grid w-full grid-cols-2 gap-x-1 gap-y-3 overflow-x-hidden sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {activeCombos.map((offer) => (
                <OfferCard
                  key={offer._id}
                  offer={offer}
                  siteId={siteId}
                  onClick={() =>
                    navigate(siteOffersPath(slug, `combos/${offer._id}`))
                  }
                />
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="font-bricolage text-base font-medium text-foreground">
              Discount Coupons
            </h2>
            {recentCoupons.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-full border-border bg-card px-4 font-plex text-sm font-normal shadow-none hover:bg-muted"
                onClick={() => navigate(discountCouponsListPath(slug))}
              >
                View all
              </Button>
            ) : null}
          </div>
          {couponsQuery.isPending ? (
            <p className="text-sm text-muted-foreground">Loading coupons…</p>
          ) : recentCoupons.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-background px-6 py-8 text-center">
              <img
                src={ticketOutlineIcon}
                alt=""
                className="mx-auto mb-3 size-8 opacity-50"
                aria-hidden="true"
              />
              <p className="text-sm font-medium">No coupons yet</p>
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={() =>
                  navigate(siteSettingsPath(slug, 'discount-coupons/new'))
                }
              >
                Create coupon
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {recentCoupons.map((coupon) => (
                <CouponCard
                  key={coupon._id}
                  coupon={coupon}
                  onClick={() =>
                    navigate(
                      siteSettingsPath(slug, `discount-coupons/${coupon._id}`),
                    )
                  }
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function OfferPhotoGrid({
  products,
  siteId,
}: {
  products: StoreOffer['products']
  siteId: string
}) {
  if (products.length === 0) {
    return (
      <div className="flex size-full items-center justify-center bg-[#E6E6E6]">
        <TagIcon className="size-10 text-[#8E8E93]" />
      </div>
    )
  }
  if (products.length === 1) {
    return <OfferPhoto siteId={siteId} image={products[0].image} className="size-full" />
  }
  if (products.length === 2) {
    return (
      <div className="flex size-full gap-0.5">
        <OfferPhoto siteId={siteId} image={products[0].image} className="min-w-0 flex-1" />
        <OfferPhoto siteId={siteId} image={products[1].image} className="min-w-0 flex-1" />
      </div>
    )
  }
  return (
    <div className="flex size-full gap-0.5">
      <OfferPhoto siteId={siteId} image={products[0].image} className="min-w-0 flex-1" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <OfferPhoto siteId={siteId} image={products[1].image} className="min-h-0 flex-1" />
        <OfferPhoto
          siteId={siteId}
          image={products[2].image}
          className="min-h-0 flex-1"
          overlay={products.length > 3 ? `${products.length - 3}+` : undefined}
        />
      </div>
    </div>
  )
}

function OfferCard({
  offer,
  siteId,
  onClick,
}: {
  offer: StoreOffer
  siteId: string
  onClick: () => void
}) {
  const { currencySymbol, siteCountry } = useSiteDashboardContext()
  const taxLabel = siteCountry.taxLabel
  const includesTax = offer.comboPriceIncludesTax !== false
  const beforeTax = includesTax
    ? null
    : beforeTaxComboTotals(offer.products, offer.comboPrice)
  const discountAmount = beforeTax ? beforeTax.discountAmount : offer.discountAmount
  const unitsLeft = offerUnitsLeftLabel(offer)
  const itemCount = offer.products.length
  const expiresBeside = offerExpiresLabel(offer)

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 w-full cursor-pointer flex-col overflow-hidden border border-[#E3E3E3] bg-white text-left transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-card"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#E3E3E3] bg-[#E6E6E6]">
        <OfferPhotoGrid products={offer.products} siteId={siteId} />
        {itemCount > 0 ? <ItemCountRibbon count={itemCount} /> : null}
      </div>

      <div className="p-3" style={{ fontFamily: 'var(--font-inter)' }}>
        <p
          className="mb-1.5 line-clamp-2 text-[15px] leading-5 text-black dark:text-foreground"
          style={{ fontFamily: 'var(--font-inter)', fontWeight: 500 }}
        >
          {offer.name}
        </p>

        <div className="mb-2 flex min-w-0 items-center" style={{ gap: 8 }}>
          <span
            className="min-w-0 truncate text-[14px] leading-none text-[#797979]"
            style={{ fontFamily: 'var(--font-inter)', fontWeight: 500 }}
          >
            {formatOfferRupee(offer.comboPrice, currencySymbol)}
          </span>
          <span
            className="inline-flex shrink-0 items-center border border-[#EAEAEA] bg-white"
            style={{
              gap: 3,
              paddingLeft: 8,
              paddingRight: 8,
              paddingTop: 3,
              paddingBottom: 3,
              borderRadius: 6,
            }}
          >
            <img
              src={shoppingIcon}
              alt=""
              width={11}
              height={11}
              className="block shrink-0 object-contain"
              style={{ width: 11, height: 11 }}
              aria-hidden="true"
            />
            <span
              className="text-[11px] text-[#4E4E4E]"
              style={{
                fontFamily: 'var(--font-inter)',
                fontWeight: 500,
                lineHeight: '14px',
              }}
            >
              {offerSoldLabel(offer)}
            </span>
          </span>
        </div>

        {discountAmount > 0 ? (
          <p
            className="mb-2 truncate text-[13px] leading-[18px] text-[#6A6A6A]"
            style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
          >
            {formatOfferRupee(discountAmount, currencySymbol)} off
          </p>
        ) : null}

        <div className="mb-1.5 flex min-w-0 items-center" style={{ gap: 8 }}>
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
                backgroundColor: '#22C55E',
                flexShrink: 0,
              }}
            />
            <span
              className="min-w-0 truncate text-[12px] text-[#111827]"
              style={{
                fontFamily: 'var(--font-inter)',
                fontWeight: 600,
                lineHeight: '16px',
              }}
            >
              Active
            </span>
            {expiresBeside ? (
              <span
                className="min-w-0 truncate text-[12px] text-[#D33737]"
                style={{
                  fontFamily: 'var(--font-inter)',
                  fontWeight: 600,
                  lineHeight: '16px',
                  marginLeft: 4,
                }}
              >
                {expiresBeside}
              </span>
            ) : null}
          </span>
        </div>

        {beforeTax ? (
          <>
            <p
              className="truncate text-[13px] leading-5 text-[#6A6A6A]"
              style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
            >
              {formatOfferRupee(offer.comboPrice, currencySymbol)} before tax
            </p>
            <p
              className="truncate text-[13px] leading-5 text-[#6A6A6A]"
              style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
            >
              Pays {formatOfferRupee(beforeTax.customerPays, currencySymbol)} incl. {taxLabel}
            </p>
          </>
        ) : null}
        {unitsLeft ? (
          <p
            className="truncate text-[13px] leading-5 text-[#6A6A6A]"
            style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
          >
            {unitsLeft}
          </p>
        ) : null}
      </div>
    </button>
  )
}

function CouponCard({
  coupon,
  onClick,
}: {
  coupon: StoreCoupon
  onClick: () => void
}) {
  const { currencySymbol } = useSiteDashboardContext()
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#E2E2E2] bg-white p-0 text-left transition hover:opacity-80"
      style={{ width: 200, height: 88, minWidth: 200 }}
    >
      <div
        className="flex h-full items-center justify-center bg-[#F5F5F5]"
        style={{ width: 50, flex: '0 0 50px' }}
      >
        <img
          src={ticketOutlineIcon}
          alt=""
          width={20}
          height={20}
          className="block size-5 shrink-0"
          aria-hidden="true"
        />
      </div>
      <div
        className="flex h-full min-w-0 flex-col justify-center"
        style={{
          width: 150,
          flex: '0 0 150px',
          paddingTop: 10,
          paddingBottom: 10,
          paddingLeft: 12,
          paddingRight: 12,
        }}
      >
        <p
          className="mb-1.5 line-clamp-2 text-[15px] leading-5 text-black"
          style={{ fontFamily: 'var(--font-plex)', fontWeight: 500 }}
        >
          {coupon.code}
        </p>
        <p
          className="truncate text-[13px] leading-[18px] text-[#8E8E93]"
          style={{ fontFamily: 'var(--font-plex)', fontWeight: 400 }}
        >
          {formatDiscountHeadline(coupon, currencySymbol)}
        </p>
      </div>
    </button>
  )
}

function OfferPhoto({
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
    <div className={cn('relative min-h-0 overflow-hidden bg-[#E6E6E6]', className)}>
      {url ? (
        overlay ? (
          <>
            <img
              src={url}
              alt=""
              className="size-full object-cover opacity-45"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-[#111827]/55 font-plex text-[22px] font-medium text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.55)]">
              {overlay}
            </div>
          </>
        ) : (
          <img src={url} alt="" className="size-full object-cover" />
        )
      ) : overlay ? (
        <div className="flex size-full items-center justify-center bg-[#111827] font-plex text-[22px] font-medium text-white">
          {overlay}
        </div>
      ) : (
        <div className="flex size-full items-center justify-center">
          <TagIcon className="size-5 text-[#8E8E93]" />
        </div>
      )}
    </div>
  )
}

export default OffersSection

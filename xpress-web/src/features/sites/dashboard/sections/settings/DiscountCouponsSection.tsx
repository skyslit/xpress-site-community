import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PlusIcon, SearchIcon, TagIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { discountCouponsErrorMessage } from '@/features/sites/api/discount-coupons.messages'
import {
  getCouponListStatus,
  isCouponListFilter,
  listStatusSortRank,
  type CouponListFilter,
} from '@/features/sites/lib/discount-coupons'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useCoupons } from '../../hooks/useDiscountCoupons'
import { CouponFilterTabs } from '../../components/settings/coupons/CouponFilterTabs'
import { CouponListCard } from '../../components/settings/coupons/CouponListCard'

const DiscountCouponsSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const siteId = site.siteId
  const {
    data: coupons,
    isPending,
    isError,
    error,
    refetch,
  } = useCoupons(siteId)
  const [searchQuery, setSearchQuery] = useState('')

  const filterParam = searchParams.get('filter')
  const listFilter: CouponListFilter =
    filterParam !== null && isCouponListFilter(filterParam)
      ? filterParam
      : 'all'

  const setListFilter = (filter: CouponListFilter) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('filter', filter)
        return next
      },
      { replace: true },
    )
  }

  usePageTitle(`Discount Coupons · ${site.name}`)

  const filteredCoupons = useMemo(() => {
    if (!coupons) return []
    let list = coupons
    const q = searchQuery.trim().toLowerCase()
    if (q) {
      list = list.filter((c) => c.code?.toLowerCase().includes(q))
    }
    if (listFilter === 'all') {
      return [...list].sort((a, b) => {
        const ra = listStatusSortRank(getCouponListStatus(a))
        const rb = listStatusSortRank(getCouponListStatus(b))
        return ra - rb
      })
    }
    return list.filter((c) => getCouponListStatus(c) === listFilter)
  }, [coupons, listFilter, searchQuery])

  if (isPending) {
    return <ScreenLoader label="Loading discount coupons" />
  }

  if (isError || !coupons) {
    return (
      <ErrorState
        title="Couldn't load discount coupons"
        description={discountCouponsErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Discount Coupons' },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Discount Coupons
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Create and manage promo codes for your store.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              className="cursor-pointer gap-1.5"
              onClick={() =>
                navigate(siteSettingsPath(slug, 'discount-coupons/new'))
              }
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              New
            </Button>
          </div>
        </div>

        <section className="space-y-3">
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search coupons by code..."
              className="bg-white pl-9 dark:bg-card"
              aria-label="Search coupons by code"
              autoCapitalize="off"
              autoCorrect="off"
            />
          </div>

          <CouponFilterTabs value={listFilter} onChange={setListFilter} />
        </section>

        {filteredCoupons.length === 0 ? (
          <EmptyState
            icon={TagIcon}
            className="bg-white dark:bg-card"
            title="No coupons to show"
            description={
              listFilter === 'all'
                ? 'Create a coupon with the New button.'
                : `No ${listFilter} coupons.`
            }
            action={
              listFilter === 'all' ? (
                <Button
                  type="button"
                  className="cursor-pointer gap-1.5"
                  onClick={() =>
                    navigate(siteSettingsPath(slug, 'discount-coupons/new'))
                  }
                >
                  <PlusIcon className="size-4" aria-hidden="true" />
                  New coupon
                </Button>
              ) : undefined
            }
          />
        ) : (
          <section className="space-y-3">
            {filteredCoupons.map((coupon) => (
              <CouponListCard
                key={coupon._id}
                coupon={coupon}
                onClick={() =>
                  navigate(
                    siteSettingsPath(slug, `discount-coupons/${coupon._id}`),
                  )
                }
              />
            ))}
          </section>
        )}
      </div>
    </div>
  )
}

export default DiscountCouponsSection

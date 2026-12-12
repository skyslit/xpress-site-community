import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { MoreHorizontalIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { discountCouponsListPath, siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { discountCouponsErrorMessage } from '@/features/sites/api/discount-coupons.messages'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useCoupon,
  useCouponStats,
  useDeleteCoupon,
} from '../../hooks/useDiscountCoupons'
import { CouponTicketCard } from '../../components/settings/coupons/CouponTicketCard'
import { CouponUsageCard } from '../../components/settings/coupons/CouponUsageCard'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const CouponDetailSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '', couponId = '' } = useParams<{
    slug: string
    couponId: string
  }>()
  const siteId = site.siteId
  const [deleteOpen, setDeleteOpen] = useState(false)

  const {
    data: coupon,
    isPending: couponPending,
    isError: couponError,
    error: couponErr,
    refetch: refetchCoupon,
  } = useCoupon(siteId, couponId)

  const {
    data: stats,
    isPending: statsPending,
    refetch: refetchStats,
  } = useCouponStats(siteId, couponId)

  const deleteCouponMutation = useDeleteCoupon(siteId)

  usePageTitle(
    coupon
      ? `${coupon.code} · Discount Coupons · ${site.name}`
      : `Coupon · ${site.name}`,
  )

  if (couponPending) {
    return <ScreenLoader label="Loading coupon" />
  }

  if (couponError || !coupon) {
    return (
      <ErrorState
        title="Couldn't load coupon"
        description={discountCouponsErrorMessage(
          couponErr,
          'This coupon may have been removed.',
        )}
        onRetry={() => {
          void refetchCoupon()
          void refetchStats()
        }}
      />
    )
  }

  const handleDelete = async () => {
    try {
      await deleteCouponMutation.mutateAsync(couponId)
      toast.success('Coupon deleted')
      navigate(discountCouponsListPath(slug))
    } catch (error) {
      toast.error(discountCouponsErrorMessage(error, 'Could not delete coupon'))
      setDeleteOpen(false)
    }
  }

  return (
    <>
      <div className="page-muted">
        <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
          <AppBreadcrumbs
            items={[
              { label: 'Settings', href: siteSettingsPath(slug) },
              {
                label: 'Discount Coupons',
                href: discountCouponsListPath(slug),
              },
              { label: coupon.code },
            ]}
          />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {coupon.code}
              </h1>
              <p className="text-sm text-black max-lg:hidden dark:text-foreground">
                Preview, copy, and manage this promo code.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() =>
                    navigate(
                      siteSettingsPath(
                        slug,
                        `discount-coupons/${coupon._id}/edit`,
                      ),
                    )
                  }
                >
                  <PencilIcon className="size-4" aria-hidden="true" />
                  Edit
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="More actions"
                    >
                      <MoreHorizontalIcon className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2Icon className="size-4" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
          <CouponTicketCard coupon={coupon} />
          <CouponUsageCard
            coupon={coupon}
            stats={stats ?? { orderCount: 0, totalSales: 0, totalDiscount: 0 }}
            loading={statsPending}
          />
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete coupon?"
        description={`"${coupon.code}" will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteCouponMutation.isPending}
        onConfirm={() => void handleDelete()}
      />
    </>
  )
}

export default CouponDetailSection

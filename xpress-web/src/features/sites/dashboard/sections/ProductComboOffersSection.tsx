import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  MoreVerticalIcon,
  PlusIcon,
  StarIcon,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  siteOffersPath,
  siteProductEditPath,
  siteProductsPath,
} from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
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
import { updateProductOfferMeta } from '@/features/sites/api/products.api'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import {
  listStoreOffersForProduct,
  type ProductComboOfferRow,
} from '@/features/sites/api/store-offers.api'
import { formatOfferRupee } from '@/features/sites/lib/offer-format'
import { formatSpan } from '@/features/sites/lib/offer-status'
import { apiErrorMessage } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useProduct } from '../hooks/useProducts'
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard'

function upcomingLabel(offer: ProductComboOfferRow, now = Date.now()): string | null {
  if (!offer.isUpcoming) return null
  const start = offer.startsAt ? new Date(offer.startsAt).getTime() : NaN
  if (!Number.isFinite(start) || start <= now) return 'Upcoming'
  return `Upcoming · starts in ${formatSpan(start - now)}`
}

function enforceFeaturedPrefix(offers: ProductComboOfferRow[]): ProductComboOfferRow[] {
  let inFeaturedBlock = true
  return offers.map((offer) => {
    if (inFeaturedBlock && offer.isFeatured) return offer
    inFeaturedBlock = false
    return offer.isFeatured ? { ...offer, isFeatured: false } : offer
  })
}

function withOrder(offers: ProductComboOfferRow[]): ProductComboOfferRow[] {
  return enforceFeaturedPrefix(offers).map((offer, index) => ({
    ...offer,
    sortIndex: index,
  }))
}

function featuredCount(offers: ProductComboOfferRow[]): number {
  let count = 0
  for (const offer of offers) {
    if (!offer.isFeatured) break
    count += 1
  }
  return count
}

function offerSignature(offers: ProductComboOfferRow[]): string {
  return offers
    .map((offer) => `${offer._id}:${offer.isFeatured ? '1' : '0'}`)
    .join('|')
}

function offerSubtitle(
  offer: ProductComboOfferRow,
  currencySymbol: string,
): string {
  const names = offer.productNames.filter(Boolean).join(', ')
  const price = formatOfferRupee(offer.comboPrice, currencySymbol)
  return names ? `${price} · ${names}` : price
}

function offerMetaFromRows(
  offers: ProductComboOfferRow[],
): Record<string, { isFeatured: boolean; sortIndex: number }> {
  const meta: Record<string, { isFeatured: boolean; sortIndex: number }> = {}
  offers.forEach((offer, index) => {
    meta[offer._id] = {
      isFeatured: offer.isFeatured,
      sortIndex: typeof offer.sortIndex === 'number' ? offer.sortIndex : index,
    }
  })
  return meta
}

const ProductComboOffersSection = () => {
  const { site, currencySymbol } = useSiteDashboardContext()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { slug = '', productId = '' } = useParams<{
    slug: string
    productId: string
  }>()
  const siteId = site.siteId

  const productQuery = useProduct(siteId, productId)
  const offersQuery = useQuery({
    queryKey: queryKeys.storeOffers.forProduct(siteId, productId),
    queryFn: () => listStoreOffersForProduct(siteId, productId),
    enabled: Boolean(siteId && productId),
  })

  const [offers, setOffers] = useState<ProductComboOfferRow[]>([])
  const [baselineSignature, setBaselineSignature] = useState('')

  useEffect(() => {
    if (!offersQuery.data) return
    const ordered = withOrder(offersQuery.data)
    setOffers(ordered)
    setBaselineSignature(offerSignature(ordered))
  }, [offersQuery.data])

  const isDirty = offerSignature(offers) !== baselineSignature
  const { confirmOpen, requestLeave, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)

  usePageTitle(
    productQuery.data?.name
      ? `Combo offers · ${productQuery.data.name}`
      : `Combo offers · ${site.name}`,
  )

  const saveMutation = useMutation({
    mutationFn: () =>
      updateProductOfferMeta(siteId, productId, offerMetaFromRows(offers)),
    onSuccess: () => {
      setBaselineSignature(offerSignature(offers))
      void queryClient.invalidateQueries({
        queryKey: queryKeys.storeOffers.forProduct(siteId, productId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.products.detail(siteId, productId),
      })
      toast.success('Combo offers updated')
      allowLeave()
      navigate(siteProductEditPath(slug, productId))
    },
    onError: (error) => {
      toast.error(productsErrorMessage(error, 'Could not save combo offers'))
    },
  })

  const updateOffers = (next: ProductComboOfferRow[]) => {
    setOffers(withOrder(next))
  }

  const canMoveUp = (index: number) => index > 0
  const canMoveDown = (index: number) => index < offers.length - 1

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= offers.length) return
    const next = [...offers]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    updateOffers(next)
  }

  const toggleFeatured = (offerId: string) => {
    const index = offers.findIndex((offer) => offer._id === offerId)
    if (index === -1) return
    const next = [...offers]
    const [item] = next.splice(index, 1)
    if (item.isFeatured) {
      next.splice(featuredCount(next), 0, { ...item, isFeatured: false })
    } else {
      next.unshift({ ...item, isFeatured: true })
    }
    updateOffers(next)
  }

  const openNewOffer = () => {
    requestLeave(() => {
      navigate(`${siteOffersPath(slug, 'combos/new')}?productId=${encodeURIComponent(productId)}`)
    })
  }

  const productName = productQuery.data?.name?.trim() || 'Product'

  if (productQuery.isPending || offersQuery.isPending) {
    return <ScreenLoader label="Loading combo offers" />
  }

  if (productQuery.isError || offersQuery.isError) {
    return (
      <ErrorState
        title="Couldn't load combo offers"
        description={apiErrorMessage(
          productQuery.error ?? offersQuery.error,
          'Check your connection and try again.',
        )}
        onRetry={() => {
          void productQuery.refetch()
          void offersQuery.refetch()
        }}
      />
    )
  }

  return (
    <div className="page-muted">
      <div className="page-width mb-[120px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Products', href: siteProductsPath(slug) },
            { label: productName, href: siteProductEditPath(slug, productId) },
            { label: 'Combo offers' },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <h1 className="font-bricolage text-2xl font-semibold text-[#111827]">
            Combo offers
          </h1>
          <Button type="button" onClick={openNewOffer}>
            <PlusIcon className="size-4" />
            New offer
          </Button>
        </div>

        {offers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D1D1] bg-white px-4 py-16 text-center">
            <p className="font-plex text-sm text-[#666666]">
              No active combo offers include this product.
            </p>
            <Button type="button" className="mt-4" onClick={openNewOffer}>
              <PlusIcon className="size-4" />
              New offer
            </Button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
            {offers.map((offer, index) => (
              <div
                key={offer._id}
                className="flex items-start gap-3 border-b border-[#EBEBEB] px-4 py-4 last:border-b-0"
              >
                <div className="flex flex-col gap-0.5 pt-0.5">
                  <button
                    type="button"
                    className="rounded p-0.5 text-[#111827] disabled:text-[#C7C7CC]"
                    disabled={!canMoveUp(index)}
                    aria-label={`Move ${offer.name} up`}
                    onClick={() => move(index, -1)}
                  >
                    <ChevronUpIcon className="size-4" />
                  </button>
                  <button
                    type="button"
                    className="rounded p-0.5 text-[#111827] disabled:text-[#C7C7CC]"
                    disabled={!canMoveDown(index)}
                    aria-label={`Move ${offer.name} down`}
                    onClick={() => move(index, 1)}
                  >
                    <ChevronDownIcon className="size-4" />
                  </button>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="font-inter text-sm font-medium text-[#111827]">
                    {offer.name}
                  </p>
                  <p className="mt-0.5 font-plex text-sm text-[#666666]">
                    {offerSubtitle(offer, currencySymbol)}
                  </p>
                  {upcomingLabel(offer) ? (
                    <p className="mt-1 font-plex text-xs text-[#8E8E93]">
                      {upcomingLabel(offer)}
                    </p>
                  ) : null}
                  {offer.isFeatured ? (
                    <p className="mt-1 font-plex text-xs font-medium text-[#1F4ACC]">
                      Featured
                    </p>
                  ) : null}
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Options for ${offer.name}`}
                    >
                      <MoreVerticalIcon className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => toggleFeatured(offer._id)}>
                      <StarIcon className="size-4" />
                      {offer.isFeatured
                        ? 'Unmark as featured'
                        : 'Mark as featured'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        )}

        {offers.length > 0 ? (
          <div className="flex justify-end">
            <Button
              type="button"
              disabled={!isDirty || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving…' : 'Save changes & exit'}
            </Button>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard changes?"
        description="You have unsaved combo offer changes."
        confirmLabel="Discard"
        variant="destructive"
        onConfirm={confirmLeave}
      />
    </div>
  )
}

export default ProductComboOffersSection

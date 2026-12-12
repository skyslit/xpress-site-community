import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  MoreVerticalIcon,
  PackageIcon,
  PauseCircleIcon,
  PencilIcon,
  PlayCircleIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import pauseRedIcon from '@/assets/images/pause-red.png'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteOffersPath, siteProductDetailPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  deleteStoreOffer,
  getStoreOffer,
  offerProductLineStatusLabel,
  setStoreOfferStatus,
  updateStoreOffer,
  type OfferProductLine,
  type OfferWritePayload,
  type StoreOffer,
} from '@/features/sites/api/store-offers.api'
import {
  beforeTaxComboTotals,
  linePayable,
  round2,
} from '@/features/sites/lib/offer-combo-price'
import {
  formatOfferRupee,
  offerImageUrl,
} from '@/features/sites/lib/offer-format'
import { formatSpan, offerStatusTone } from '@/features/sites/lib/offer-status'
import { apiErrorMessage } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { ItemCountRibbon } from '../../components/offers/ItemCountRibbon'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useTaxSettings } from '../../hooks/useTaxSettings'
import { cn } from '@/lib/utils'

const PAGE_BG = '#F7F7F7'
const STATUS_GREEN = '#16A34A'
const TERM_BLUE = '#1F4ACC'
const PAUSE_RED = '#B52828'
const LABEL_GRAY = '#4B4B4B'

function formatPercent(value: number): string {
  const rounded = round2(value)
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
}

function unitsAvailable(offer: StoreOffer): number | null {
  const limit = offer.maxOrderQuantity
  if (limit === undefined || limit === null) return null
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 0) return null
  return limit
}

function validityCaption(offer: StoreOffer, now = Date.now()): string {
  const startMs = offer.startsAt ? new Date(offer.startsAt).getTime() : NaN
  const endMs = offer.endsAt ? new Date(offer.endsAt).getTime() : NaN

  let left = 'No start date'
  if (Number.isFinite(startMs)) {
    const startLabel = new Date(startMs).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    left = startMs > now ? `Starts on ${startLabel}` : `Started on ${startLabel}`
  }

  let right = 'Offer runs indefinitely'
  if (Number.isFinite(endMs)) {
    const endLabel = new Date(endMs).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    right =
      endMs <= now
        ? `Expired ${formatSpan(now - endMs)} ago`
        : `Ends on ${endLabel}`
  }
  return `${left} | ${right}`
}

function offerPricing(offer: StoreOffer) {
  const includesTax = offer.comboPriceIncludesTax !== false
  const beforeTax = includesTax
    ? null
    : beforeTaxComboTotals(offer.products, offer.comboPrice)
  const compareAt = offer.totalPrice
  const discountAmount = beforeTax?.discountAmount ?? offer.discountAmount
  const discountPercent = compareAt > 0 ? (discountAmount / compareAt) * 100 : 0
  const customerPays = beforeTax?.customerPays ?? offer.comboPrice
  return {
    includesTax,
    compareAt,
    sale: offer.comboPrice,
    discountAmount,
    discountPercent,
    customerPays,
  }
}

function offerWritePayload(
  offer: StoreOffer,
  maxOrderQuantity: number | null,
): OfferWritePayload {
  return {
    type: 'combo',
    name: offer.name,
    productIds: offer.products.map((line) => line.productId),
    comboPrice: offer.comboPrice,
    comboPriceIncludesTax: offer.comboPriceIncludesTax !== false,
    productLinePrices: offer.products.map((line) => ({
      productId: line.productId,
      comboLinePrice: line.comboLinePrice,
    })),
    maxQuantityPerOrder:
      typeof offer.maxQuantityPerOrder === 'number' &&
      offer.maxQuantityPerOrder >= 1
        ? offer.maxQuantityPerOrder
        : null,
    maxOrderQuantity,
    enabled: offer.enabled !== false,
    showEndCountdown: Boolean(offer.showEndCountdown),
    startsAt: offer.startsAt ?? null,
    endsAt: offer.endsAt ?? null,
  }
}

const ComboOfferViewSection = () => {
  const { site, currencySymbol, siteCountry } = useSiteDashboardContext()
  const taxLabel = siteCountry.taxLabel
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { slug = '', offerId = '' } = useParams<{
    slug: string
    offerId: string
  }>()
  const siteId = site.siteId
  const { data: taxSettings } = useTaxSettings(siteId)
  const [confirm, setConfirm] = useState<'pause' | 'resume' | 'delete' | null>(
    null,
  )
  const [addStockOpen, setAddStockOpen] = useState(false)
  const [stockToAdd, setStockToAdd] = useState('')

  const offerQuery = useQuery({
    queryKey: queryKeys.storeOffers.detail(siteId, offerId),
    queryFn: () => getStoreOffer(siteId, offerId),
    enabled: Boolean(siteId && offerId),
  })

  const offer = offerQuery.data
  usePageTitle(
    offer?.name ? `${offer.name} · Offers` : `Combo offer · ${site.name}`,
  )

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.storeOffers.all(siteId),
    })
  }

  const statusMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      setStoreOfferStatus(siteId, offerId, enabled),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        queryKeys.storeOffers.detail(siteId, offerId),
        updated,
      )
      invalidate()
      toast.success(updated.enabled === false ? 'Offer paused' : 'Offer resumed')
      setConfirm(null)
    },
    onError: (error, enabled) => {
      toast.error(
        apiErrorMessage(
          error,
          enabled ? 'Could not resume offer' : 'Could not pause offer',
        ),
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteStoreOffer(siteId, offerId),
    onSuccess: () => {
      invalidate()
      toast.success('Offer deleted')
      navigate(siteOffersPath(slug, 'combos'))
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, 'Could not delete offer'))
    },
  })

  const addStockMutation = useMutation({
    mutationFn: (qty: number) => {
      const current = offerQuery.data
      if (!current) throw new Error('Offer not loaded')
      return updateStoreOffer(
        siteId,
        offerId,
        offerWritePayload(current, qty),
      )
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(
        queryKeys.storeOffers.detail(siteId, offerId),
        updated,
      )
      invalidate()
      toast.success('Stock updated')
      setAddStockOpen(false)
      setStockToAdd('')
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, 'Could not update stock'))
    },
  })

  if (offerQuery.isPending) {
    return <ScreenLoader label="Loading offer" />
  }

  if (offerQuery.isError || !offer) {
    return (
      <ErrorState
        title="Couldn't load this offer"
        description={apiErrorMessage(
          offerQuery.error,
          'Check your connection and try again.',
        )}
        onRetry={() => void offerQuery.refetch()}
      />
    )
  }

  const pricing = offerPricing(offer)
  const available = unitsAvailable(offer)
  const inStock = available == null || available > 0
  const tone = offerStatusTone(offer)
  const isPaused = tone === 'disabled'
  const statusLabel =
    tone === 'upcoming'
      ? 'Upcoming'
      : tone === 'expired'
        ? 'Expired'
        : isPaused
          ? 'Paused'
          : 'Active'
  const statusColor =
    tone === 'active' || tone === 'upcoming' ? STATUS_GREEN : '#9CA3AF'

  return (
    <div className="-mx-6 -mt-6 -mb-16 flex min-h-full flex-1 flex-col bg-page-canvas px-6 pt-6 pb-16 dark:bg-background">
      <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Offers', href: siteOffersPath(slug) },
            { label: 'Combo Offers', href: siteOffersPath(slug, 'combos') },
            { label: offer.name || 'Combo offer' },
          ]}
        />

        <div className="flex min-w-0 items-center justify-between gap-3">
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight sm:text-xl">
            {offer.name?.trim() || 'Combo offer'}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={statusMutation.isPending || deleteMutation.isPending}
              onClick={() =>
                navigate(siteOffersPath(slug, `combos/${offerId}/edit`))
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
                  size="icon-sm"
                  aria-label="More actions"
                  disabled={
                    statusMutation.isPending || deleteMutation.isPending
                  }
                >
                  <MoreVerticalIcon className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48 w-auto">
                <DropdownMenuItem
                  onClick={() => setConfirm(isPaused ? 'resume' : 'pause')}
                >
                  {isPaused ? (
                    <PlayCircleIcon className="size-4" aria-hidden="true" />
                  ) : (
                    <PauseCircleIcon className="size-4" aria-hidden="true" />
                  )}
                  {isPaused ? 'Resume' : 'Pause'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setConfirm('delete')}
                >
                  <Trash2Icon className="size-4" aria-hidden="true" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div
          className="overflow-hidden rounded-xl border max-sm:-mx-6 max-sm:rounded-none max-sm:border-0"
          style={{ backgroundColor: PAGE_BG }}
        >
          <div
            className="relative min-h-[360px] justify-center"
            style={{ backgroundColor: '#F0F0F0' }}
          >
            {offer.products.length > 0 ? (
              <ItemCountRibbon
                count={offer.products.length}
                className="pointer-events-none absolute top-3 left-5 z-[2]"
              />
            ) : null}
            <div className="flex w-full flex-wrap content-center justify-start gap-2.5 px-5 pt-11 pb-4">
              {offer.products.map((line) => (
                <ProductCard
                  key={line.productId}
                  line={line}
                  siteId={siteId}
                  slug={slug}
                />
              ))}
            </div>
          </div>

          <div
            className="px-5 pt-7 pb-2"
            style={{ backgroundColor: PAGE_BG }}
          >
            <p
              className={cn(
                'mb-3.5 text-[12px] font-semibold tracking-[0.4px]',
                inStock ? 'text-[#219D11]' : 'text-[#9CA3AF]',
              )}
              style={{ fontFamily: 'var(--font-inter)', fontWeight: 600 }}
            >
              {inStock ? 'IN STOCK' : 'OUT OF STOCK'}
            </p>

            <h1
              className="font-bricolage mb-2.5 text-[26px] leading-8 text-[#111827] max-sm:text-[22px] max-sm:leading-7"
              style={{ fontWeight: 600 }}
            >
              {offer.name}
            </h1>

            <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-[#EBEBEB] pb-3.5">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: statusColor }}
              />
              <span
                className="text-[14px] text-black"
                style={{ fontFamily: 'var(--font-plex)', fontWeight: 600 }}
              >
                {statusLabel}
              </span>
              <span
                aria-hidden="true"
                className="mx-0.5 h-3 w-px shrink-0 bg-[#D1D5DB]"
              />
              <span
                className="min-w-[160px] flex-1 text-[13px] text-black max-sm:min-w-0 max-sm:text-[12px]"
                style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
              >
                {validityCaption(offer)}
              </span>
            </div>

            <div className="mb-6 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span
                    className="text-[28px] leading-[34px] text-[#111827] max-sm:text-[24px] max-sm:leading-[30px]"
                    style={{ fontFamily: 'var(--font-inter)', fontWeight: 600 }}
                  >
                    {formatOfferRupee(pricing.sale, currencySymbol)}
                  </span>
                  {pricing.compareAt > pricing.sale ? (
                    <span
                      className="text-[16px] text-[#6E6E6E] line-through max-sm:text-[14px]"
                      style={{
                        fontFamily: 'var(--font-inter)',
                        fontWeight: 400,
                      }}
                    >
                      {formatOfferRupee(pricing.compareAt, currencySymbol)}
                    </span>
                  ) : null}
                </div>
                <p
                  className="mt-0.5 text-[13px] text-[#4B4B4B] max-sm:text-[12px]"
                  style={{ fontFamily: 'var(--font-inter)', fontWeight: 500 }}
                >
                  {pricing.includesTax ? 'including tax' : 'excluding tax'}
                </p>
              </div>
              {pricing.discountPercent > 0 ? (
                <span
                  className="mt-2 shrink-0 text-[16px] text-[#E27242] max-sm:text-[14px]"
                  style={{ fontFamily: 'var(--font-inter)', fontWeight: 600 }}
                >
                  {formatPercent(pricing.discountPercent)}% OFF
                </span>
              ) : null}
            </div>

            <div className="mb-3 space-y-2 rounded-xl border border-[#E5E5E5] bg-white px-3.5 py-3.5">
              <div className="flex items-start gap-2">
                <span
                  className="text-[15px] leading-[22px] max-sm:text-[13px] max-sm:leading-5"
                  style={{
                    color: TERM_BLUE,
                    fontFamily: 'var(--font-plex)',
                    fontWeight: 500,
                  }}
                >
                  –
                </span>
                <p
                  className="flex-1 text-[14px] leading-[22px] max-sm:text-[13px] max-sm:leading-5"
                  style={{
                    color: TERM_BLUE,
                    fontFamily: 'var(--font-inter)',
                    fontWeight: 500,
                  }}
                >
                  Discount {formatOfferRupee(pricing.discountAmount, currencySymbol)}
                  {!pricing.includesTax ? ' before tax' : ''}
                  {pricing.discountPercent > 0
                    ? ` (${formatPercent(pricing.discountPercent)}% OFF)`
                    : ''}
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span
                  className="text-[15px] leading-[22px] max-sm:text-[13px] max-sm:leading-5"
                  style={{
                    color: TERM_BLUE,
                    fontFamily: 'var(--font-plex)',
                    fontWeight: 500,
                  }}
                >
                  –
                </span>
                <p
                  className="flex-1 text-[14px] leading-[22px] text-[#0B0B0B] max-sm:text-[13px] max-sm:leading-5"
                  style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
                >
                  Customer pays{' '}
                  <span style={{ fontWeight: 500 }}>
                    {formatOfferRupee(pricing.customerPays, currencySymbol)}
                    {taxSettings?.gstEnabled ? ` including ${taxLabel}` : ''}
                  </span>
                </p>
              </div>
              {typeof offer.maxQuantityPerOrder === 'number' &&
              offer.maxQuantityPerOrder >= 1 ? (
                <div className="flex items-start gap-2">
                  <span
                    className="text-[15px] leading-[22px] max-sm:text-[13px] max-sm:leading-5"
                    style={{
                      color: TERM_BLUE,
                      fontFamily: 'var(--font-plex)',
                      fontWeight: 500,
                    }}
                  >
                    –
                  </span>
                  <p
                    className="flex-1 text-[14px] leading-[22px] text-[#111827] max-sm:text-[13px] max-sm:leading-5"
                    style={{ fontFamily: 'var(--font-plex)', fontWeight: 400 }}
                  >
                    This offer has a per order limit of{' '}
                    {offer.maxQuantityPerOrder} quantity
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mb-2.5 w-full rounded-xl border border-[#E5E5E5] bg-white px-4 py-3.5 text-center">
              <p
                className="mb-1 text-[13px] text-black max-sm:text-[12px]"
                style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
              >
                Orders
              </p>
              <p
                className="text-[22px] text-[#111827] max-sm:text-[20px]"
                style={{ fontFamily: 'var(--font-inter)', fontWeight: 600 }}
              >
                {offer.ordersCount ?? 0}
              </p>
            </div>

            <button
              type="button"
              disabled={statusMutation.isPending || deleteMutation.isPending}
              onClick={() => setConfirm(isPaused ? 'resume' : 'pause')}
              className="mb-[22px] flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E5E5E5] bg-white py-3.5 transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:opacity-60"
            >
              {isPaused ? (
                <PlayCircleIcon className="size-4 text-black" />
              ) : (
                <img
                  src={pauseRedIcon}
                  alt=""
                  className="size-[15px] object-contain"
                  aria-hidden="true"
                />
              )}
              <span
                className="text-[15px] max-sm:text-[13px]"
                style={{
                  color: isPaused ? '#000000' : PAUSE_RED,
                  fontFamily: 'var(--font-inter)',
                  fontWeight: 600,
                }}
              >
                {isPaused ? 'Resume Offer' : 'Pause Offer'}
              </span>
            </button>

            <p
              className="mb-2.5 text-[14px] max-sm:text-[13px]"
              style={{
                color: LABEL_GRAY,
                fontFamily: 'var(--font-plex)',
                fontWeight: 500,
              }}
            >
              Stock
            </p>
            <div className="mb-[22px] flex items-center justify-between gap-3 rounded-xl border border-[#E5E5E5] px-3.5 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <PackageIcon className="size-5 shrink-0 text-[#6B7280]" />
                <span
                  className="text-[15px] text-[#111827] max-sm:text-[13px]"
                  style={{ fontFamily: 'var(--font-plex)', fontWeight: 500 }}
                >
                  {available == null ? 'Unlimited' : `${available} available`}
                </span>
              </div>
              <button
                type="button"
                disabled={addStockMutation.isPending}
                onClick={() => {
                  setStockToAdd('')
                  setAddStockOpen(true)
                }}
                className="cursor-pointer rounded-full border border-[#E5E5E5] bg-white px-3.5 py-2 text-[15px] text-[#111827] transition-opacity hover:opacity-80 max-sm:px-3 max-sm:py-1.5 max-sm:text-[13px] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:opacity-60"
                style={{ fontFamily: 'var(--font-plex)', fontWeight: 500 }}
              >
                <span className="text-xl leading-5 max-sm:text-base">+</span>{' '}
                Add Stock
              </button>
            </div>
          </div>
        </div>
      </div>

      <Dialog
        open={addStockOpen}
        onOpenChange={(open) => {
          setAddStockOpen(open)
          if (!open) setStockToAdd('')
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add stock</DialogTitle>
            <DialogDescription>
              {available == null ? (
                'This offer currently has unlimited stock. Enter how many units to make available.'
              ) : (
                <>
                  Currently{' '}
                  <span className="font-medium text-black">{available} available</span>.
                  Enter how many units to add.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel>Quantity to add</FieldLabel>
            <Input
              type="text"
              inputMode="numeric"
              value={stockToAdd}
              onChange={(e) =>
                setStockToAdd(e.target.value.replace(/\D/g, ''))
              }
              placeholder="0"
              autoFocus
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              onClick={() => setAddStockOpen(false)}
              disabled={addStockMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="cursor-pointer"
              disabled={
                addStockMutation.isPending ||
                !stockToAdd ||
                Number(stockToAdd) < 1
              }
              onClick={() => {
                const qty = Number(stockToAdd)
                if (!Number.isInteger(qty) || qty < 1) return
                addStockMutation.mutate(qty)
              }}
            >
              {addStockMutation.isPending ? 'Saving…' : 'Add stock'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirm === 'pause'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Pause offer"
        description="Customers won’t see this offer until you resume it."
        confirmLabel="Pause"
        variant="destructive"
        loading={statusMutation.isPending}
        onConfirm={() => statusMutation.mutate(false)}
      />
      <ConfirmDialog
        open={confirm === 'resume'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Resume offer"
        description="Customers will be able to see and use this offer again."
        confirmLabel="Resume"
        loading={statusMutation.isPending}
        onConfirm={() => statusMutation.mutate(true)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Delete offer"
        description="This offer will be permanently removed."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  )
}

function ProductCard({
  line,
  siteId,
  slug,
}: {
  line: OfferProductLine
  siteId: string
  slug: string
}) {
  const { currencySymbol } = useSiteDashboardContext()
  const url = offerImageUrl(siteId, line.image)
  const price = linePayable(line)
  const statusLabel = offerProductLineStatusLabel(line)
  return (
    <Link
      to={siteProductDetailPath(slug, line.productId)}
      className="w-[148px] max-lg:w-[calc((100%-20px)/3)] shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#E5E5E5] bg-white transition-opacity hover:opacity-80"
    >
      <div className="relative flex h-44 max-lg:h-[88px] w-full items-center justify-center overflow-hidden bg-muted">
        {url ? (
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <PackageIcon className="size-5 max-lg:size-4 text-[#8E8E93]" />
        )}
        {statusLabel ? (
          <span
            className="absolute bottom-1.5 left-1.5 right-1.5 truncate rounded bg-[#FF3B30] px-1.5 py-0.5 text-center text-[10px] font-semibold leading-tight tracking-wide text-white max-lg:text-[9px]"
            style={{ fontFamily: 'var(--font-plex)' }}
          >
            {statusLabel}
          </span>
        ) : null}
      </div>
      <div className="space-y-0.5 p-2.5 max-lg:p-1.5">
        <p
          className="line-clamp-2 text-sm max-lg:text-[11px] max-lg:leading-tight text-[#0B0B0B]"
          style={{ fontFamily: 'var(--font-inter)', fontWeight: 400 }}
        >
          {line.name || 'Product'}
        </p>
        <p className="text-sm max-lg:text-[11px] text-muted-foreground">
          {formatOfferRupee(price, currencySymbol)}
        </p>
      </div>
    </Link>
  )
}

export default ComboOfferViewSection

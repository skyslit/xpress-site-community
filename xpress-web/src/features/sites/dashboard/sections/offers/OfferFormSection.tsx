import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Loader2Icon,
  MoreVerticalIcon,
  PackageIcon,
  PlusIcon,
  SaveIcon,
  StoreIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteOffersPath } from '@/app/router/paths'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  createStoreOffer,
  deleteStoreOffer,
  fetchOfferProductsByIds,
  getStoreOffer,
  updateStoreOffer,
  type OfferWritePayload,
} from '@/features/sites/api/store-offers.api'
import {
  gstOnExTax,
  lineBase,
  linePayable,
  round2,
  splitComboDiscounts,
  toPaise,
} from '@/features/sites/lib/offer-combo-price'
import { formatOfferRupee, offerImageUrl } from '@/features/sites/lib/offer-format'
import { apiErrorMessage } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useCouponProducts } from '../../hooks/useDiscountCoupons'
import { useIsInView } from '../../hooks/useIsInView'
import { useTaxSettings } from '../../hooks/useTaxSettings'
import { CouponScopePicker } from '../../components/settings/coupons/CouponScopePicker'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'

const MAX_PRODUCTS = 5

type ComboLine = {
  productId: string
  name: string
  price: number
  originalPrice: number
  image?: string
  missing?: boolean
  gstRate?: number
  taxInclusive?: boolean
  taxAmount?: number
  payablePrice?: number
  originalTaxAmount?: number
  payableOriginalPrice?: number
}

function optionalWholeNumber(text: string): number | null | 'invalid' {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (!/^\d+$/.test(trimmed)) return 'invalid'
  const value = Number(trimmed)
  return Number.isInteger(value) && value >= 1 ? value : 'invalid'
}

function toLocalInputValue(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalInputValue(value: string): Date | null {
  if (!value.trim()) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function taxFieldsFrom(source: {
  gstRate?: number
  taxInclusive?: boolean
  taxAmount?: number
  payablePrice?: number
  originalTaxAmount?: number
  payableOriginalPrice?: number
}) {
  return {
    gstRate: source.gstRate,
    taxInclusive: source.taxInclusive,
    taxAmount: source.taxAmount,
    payablePrice: source.payablePrice,
    originalTaxAmount: source.originalTaxAmount,
    payableOriginalPrice: source.payableOriginalPrice,
  }
}

function lineOriginal(
  price: number,
  originalPrice: number | null | undefined,
): number {
  return typeof originalPrice === 'number' && Number.isFinite(originalPrice)
    ? originalPrice
    : price
}

function taxNote(
  amount: number,
  taxAmount: number | undefined,
  gstRate: number | undefined,
  taxInclusive: boolean | undefined,
  currencySymbol: string,
  taxLabel: string,
): string {
  if (!gstRate || gstRate <= 0) return formatOfferRupee(amount, currencySymbol)
  if (taxInclusive) return `${formatOfferRupee(amount, currencySymbol)} incl. ${taxLabel}`
  return `${formatOfferRupee(amount, currencySymbol)} + ${formatOfferRupee(taxAmount ?? 0, currencySymbol)} ${taxLabel}`
}

function formatAmountInput(paise: number): string {
  const rupees = paise / 100
  return Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2)
}

function formatPercent(value: number): string {
  const rounded = round2(value)
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
}

function afterDiscountNote(
  line: ComboLine,
  keptPaise: number,
  includesTax: boolean,
  currencySymbol: string,
  taxLabel: string,
): string {
  const kept = keptPaise / 100
  const rate = line.gstRate ?? 0
  if (includesTax) return rate > 0 ? `${formatOfferRupee(kept, currencySymbol)} incl. ${taxLabel}` : formatOfferRupee(kept, currencySymbol)
  if (rate > 0) {
    return `${formatOfferRupee(kept, currencySymbol)} + ${formatOfferRupee(gstOnExTax(kept, rate), currencySymbol)} ${taxLabel}`
  }
  return formatOfferRupee(kept, currencySymbol)
}

function parseDiscountDraft(text: string): {
  normalized: string
  value: number | null
} {
  const cleaned = text.replace(/[^0-9.]/g, '')
  const dot = cleaned.indexOf('.')
  const normalized =
    dot === -1
      ? cleaned
      : `${cleaned.slice(0, dot + 1)}${cleaned.slice(dot + 1).replace(/\./g, '')}`
  if (normalized === '' || normalized === '.') return { normalized, value: null }
  const value = Number(normalized)
  if (!Number.isFinite(value)) return { normalized, value: null }
  return { normalized, value }
}

const OfferFormSection = () => {
  const { site, currencySymbol, siteCountry } = useSiteDashboardContext()
  const taxLabel = siteCountry.taxLabel
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { slug = '', offerId } = useParams<{ slug: string; offerId?: string }>()
  const [searchParams] = useSearchParams()
  const isEdit = Boolean(offerId)
  const siteId = site.siteId
  const { data: taxSettings } = useTaxSettings(siteId)
  const initialProductId = searchParams.get('productId')?.trim() || ''

  const [name, setName] = useState('')
  const [lines, setLines] = useState<ComboLine[]>([])
  const [comboPriceText, setComboPriceText] = useState('')
  const [comboPriceIncludesTax, setComboPriceIncludesTax] = useState(true)
  const [maxPerOrderText, setMaxPerOrderText] = useState('')
  const [maxOrderText, setMaxOrderText] = useState('')
  const [lockedDiscounts, setLockedDiscounts] = useState<Record<string, number>>(
    {},
  )
  const [discountDrafts, setDiscountDrafts] = useState<Record<string, string>>(
    {},
  )
  const [enabled, setEnabled] = useState(true)
  const [showEndCountdown, setShowEndCountdown] = useState(false)
  const [hasLimitedStock, setHasLimitedStock] = useState(false)
  const [hasStartDate, setHasStartDate] = useState(false)
  const [hasEndDate, setHasEndDate] = useState(false)
  const [startsAt, setStartsAt] = useState<Date | null>(null)
  const [endsAt, setEndsAt] = useState<Date | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [applyingProducts, setApplyingProducts] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  usePageTitle(
    isEdit ? `Edit combo · ${site.name}` : `New combo · ${site.name}`,
  )

  const offerQuery = useQuery({
    queryKey: queryKeys.storeOffers.detail(siteId, offerId ?? ''),
    queryFn: () => getStoreOffer(siteId, offerId!),
    enabled: isEdit && Boolean(siteId && offerId),
  })

  const { data: pickerProducts = [], isFetching: productsFetching } =
    useCouponProducts(siteId, pickerOpen)

  useEffect(() => {
    if (!isEdit || !offerQuery.data) return
    const offer = offerQuery.data
    setName(offer.name)
    setEnabled(offer.enabled !== false)
    setShowEndCountdown(offer.showEndCountdown === true)
    const startDate = offer.startsAt ? new Date(offer.startsAt) : null
    setStartsAt(startDate)
    setHasStartDate(startDate != null)
    const endDate = offer.endsAt ? new Date(offer.endsAt) : null
    setEndsAt(endDate)
    setHasEndDate(endDate != null)
    setComboPriceIncludesTax(offer.comboPriceIncludesTax !== false)
    const maxPer =
      typeof offer.maxQuantityPerOrder === 'number' &&
      offer.maxQuantityPerOrder >= 1
        ? String(offer.maxQuantityPerOrder)
        : ''
    const maxOrder =
      typeof offer.maxOrderQuantity === 'number' && offer.maxOrderQuantity >= 1
        ? String(offer.maxOrderQuantity)
        : ''
    setMaxPerOrderText(maxPer)
    setMaxOrderText(maxOrder)
    setHasLimitedStock(maxPer !== '' || maxOrder !== '')
    setComboPriceText(
      Number.isFinite(offer.comboPrice) ? String(offer.comboPrice) : '',
    )
    setLockedDiscounts({})
    setDiscountDrafts({})

    let cancelled = false
    const ids = offer.products.map((line) => line.productId)
    const includesTax = offer.comboPriceIncludesTax !== false
    void fetchOfferProductsByIds(siteId, ids).then((details) => {
      if (cancelled) return
      const byId = new Map(details.map((p) => [p._id, p]))
      const nextLines: ComboLine[] = offer.products.map((line) => {
        const live = byId.get(line.productId)
        if (!live) {
          return {
            productId: line.productId,
            name: line.name,
            price: line.price,
            originalPrice: line.originalPrice,
            missing: true,
            ...taxFieldsFrom(line),
          }
        }
        return {
          productId: live._id,
          name: live.name,
          price: live.price,
          originalPrice: lineOriginal(live.price, live.originalPrice),
          image: live.images?.[0],
          ...taxFieldsFrom(live),
        }
      })
      setLines(nextLines)

      const nextLocks: Record<string, number> = {}
      const nextDrafts: Record<string, string> = {}
      for (const built of nextLines) {
        const snap = offer.products.find((row) => row.productId === built.productId)
        const saved = snap?.comboLinePrice
        if (typeof saved !== 'number') continue
        const base = lineBase(built, includesTax)
        const discount = round2(base - saved)
        nextLocks[built.productId] = discount
        nextDrafts[built.productId] = formatAmountInput(toPaise(discount))
      }
      setLockedDiscounts(nextLocks)
      setDiscountDrafts(nextDrafts)
    })
    return () => {
      cancelled = true
    }
  }, [isEdit, offerQuery.data, siteId])

  useEffect(() => {
    if (isEdit || !siteId || !initialProductId) return
    let cancelled = false
    setApplyingProducts(true)
    void fetchOfferProductsByIds(siteId, [initialProductId])
      .then((details) => {
        if (cancelled) return
        const live = details[0]
        if (!live) return
        setLines((current) => {
          if (current.length > 0) return current
          return [
            {
              productId: live._id,
              name: live.name,
              price: live.price,
              originalPrice: lineOriginal(live.price, live.originalPrice),
              image: live.images?.[0],
              ...taxFieldsFrom(live),
            },
          ]
        })
      })
      .finally(() => {
        if (!cancelled) setApplyingProducts(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialProductId, isEdit, siteId])

  const totalPrice = round2(
    lines.reduce((sum, line) => sum + linePayable(line), 0),
  )
  const totalGst = round2(
    lines.reduce(
      (sum, line) =>
        sum +
        (typeof line.taxAmount === 'number' && Number.isFinite(line.taxAmount)
          ? line.taxAmount
          : 0),
      0,
    ),
  )
  const basisPaise = lines.reduce(
    (sum, line) => sum + toPaise(lineBase(line, comboPriceIncludesTax)),
    0,
  )
  const priceBasisTotal = basisPaise / 100
  const comboPrice = Number(comboPriceText)
  const comboTargetPaise = Number.isFinite(comboPrice)
    ? toPaise(comboPrice)
    : null
  const comboPriceValid =
    comboPriceText.trim() !== '' &&
    comboTargetPaise != null &&
    comboTargetPaise >= 0 &&
    comboTargetPaise <= basisPaise

  const discountSplit =
    comboPriceValid && comboTargetPaise != null && lines.length > 0
      ? splitComboDiscounts(
          lines.map((line) => ({
            productId: line.productId,
            basePaise: toPaise(lineBase(line, comboPriceIncludesTax)),
            lockedDiscount: lockedDiscounts[line.productId],
          })),
          comboTargetPaise,
        )
      : null

  const discountAmount =
    comboPriceValid && comboTargetPaise != null
      ? (basisPaise - comboTargetPaise) / 100
      : null
  const discountPercent =
    discountAmount != null && priceBasisTotal > 0
      ? round2((discountAmount / priceBasisTotal) * 100)
      : discountAmount === 0
        ? 0
        : null

  const customerPaysPaise =
    comboPriceIncludesTax || !discountSplit
      ? null
      : lines.reduce((sum, line) => {
          const row = discountSplit.byId[line.productId]
          if (!row) return sum
          const kept = row.keptPaise / 100
          return sum + row.keptPaise + toPaise(gstOnExTax(kept, line.gstRate))
        }, 0)

  const maxPerOrder = optionalWholeNumber(maxPerOrderText)
  const maxOrderQuantity = optionalWholeNumber(maxOrderText)
  const datesValid =
    !hasStartDate ||
    !hasEndDate ||
    !startsAt ||
    !endsAt ||
    endsAt.getTime() > startsAt.getTime()
  const quantityLimitsValid = !hasLimitedStock
    ? true
    : maxPerOrder !== 'invalid' && maxOrderQuantity !== 'invalid'
  const hasMissingProduct = lines.some((line) => line.missing)

  const canSave =
    name.trim().length > 0 &&
    lines.length > 0 &&
    lines.length <= MAX_PRODUCTS &&
    !hasMissingProduct &&
    comboPriceValid &&
    discountSplit?.feasible === true &&
    quantityLimitsValid &&
    datesValid

  useEffect(() => {
    const ids = new Set(lines.map((line) => line.productId))
    setLockedDiscounts((current) => {
      const keys = Object.keys(current)
      if (keys.every((id) => ids.has(id))) return current
      const next: Record<string, number> = {}
      for (const id of keys) {
        if (ids.has(id)) next[id] = current[id]
      }
      return next
    })
    setDiscountDrafts((current) => {
      const keys = Object.keys(current)
      if (keys.every((id) => ids.has(id))) return current
      const next: Record<string, string> = {}
      for (const id of keys) {
        if (ids.has(id)) next[id] = current[id]
      }
      return next
    })
  }, [lines])

  const clearDiscountOverrides = () => {
    setLockedDiscounts({})
    setDiscountDrafts({})
  }

  const comboPaiseFromLocks = (locks: Record<string, number>) =>
    lines.reduce((sum, line) => {
      const basePaise = toPaise(lineBase(line, comboPriceIncludesTax))
      const locked = locks[line.productId]
      const discountPaise =
        locked == null || !Number.isFinite(locked)
          ? 0
          : Math.min(basePaise, Math.max(0, toPaise(locked)))
      return sum + (basePaise - discountPaise)
    }, 0)

  /** Snapshot auto-split discounts so editing one line does not wipe the others. */
  const freezeEffectiveDiscounts = () => {
    const next: Record<string, number> = { ...lockedDiscounts }
    for (const line of lines) {
      if (line.productId in next) continue
      const row = discountSplit?.byId[line.productId]
      next[line.productId] = row ? row.discountPaise / 100 : 0
    }
    return next
  }

  const onComboPriceChange = (text: string) => {
    setComboPriceText(text)
    clearDiscountOverrides()
  }

  const onComboPriceIncludesTax = (value: boolean) => {
    setComboPriceIncludesTax(value)
    clearDiscountOverrides()
  }

  const onDiscountText = (productId: string, text: string) => {
    const { normalized, value } = parseDiscountDraft(text)
    if (normalized === '') {
      const nextLocks = freezeEffectiveDiscounts()
      nextLocks[productId] = 0
      setLockedDiscounts(nextLocks)
      setDiscountDrafts((current) => ({ ...current, [productId]: '' }))
      setComboPriceText(formatAmountInput(comboPaiseFromLocks(nextLocks)))
      return
    }
    if (value == null) {
      setDiscountDrafts((current) => ({ ...current, [productId]: normalized }))
      return
    }

    const line = lines.find((item) => item.productId === productId)
    const base = line ? lineBase(line, comboPriceIncludesTax) : 0
    const decimals = normalized.includes('.') ? normalized.split('.')[1].length : 0
    const rounded = round2(value)
    const clamped = Math.min(base, Math.max(0, rounded))
    const display =
      decimals > 2 ? formatAmountInput(toPaise(clamped)) : normalized
    setDiscountDrafts((current) => ({ ...current, [productId]: display }))
    const nextLocks = freezeEffectiveDiscounts()
    nextLocks[productId] = clamped
    setLockedDiscounts(nextLocks)
    setComboPriceText(formatAmountInput(comboPaiseFromLocks(nextLocks)))
  }

  const discountWarningFor = (productId: string, base: number) => {
    const draft = discountDrafts[productId]
    if (draft == null || draft === '') return null
    const { value } = parseDiscountDraft(draft)
    if (value == null) return null
    if (value > base) {
      return `Max discount is ${formatOfferRupee(base, currencySymbol)}`
    }
    if (value < 0) return 'Discount can’t be negative'
    return null
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.storeOffers.all(siteId),
    })
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!discountSplit?.feasible) {
        throw new Error('Combo line prices are not valid')
      }
      const productLinePrices = lines.map((line) => ({
        productId: line.productId,
        comboLinePrice: round2(discountSplit.byId[line.productId].keptPaise / 100),
      }))
      const payload: OfferWritePayload = {
        type: 'combo',
        name: name.trim(),
        productIds: lines.map((line) => line.productId),
        comboPrice,
        comboPriceIncludesTax,
        productLinePrices,
        maxQuantityPerOrder: hasLimitedStock
          ? typeof maxPerOrder === 'number'
            ? maxPerOrder
            : null
          : null,
        maxOrderQuantity: hasLimitedStock
          ? typeof maxOrderQuantity === 'number'
            ? maxOrderQuantity
            : null
          : null,
        enabled,
        showEndCountdown: hasEndDate && endsAt != null ? showEndCountdown : false,
        startsAt: hasStartDate && startsAt ? startsAt.toISOString() : null,
        endsAt: hasEndDate && endsAt ? endsAt.toISOString() : null,
      }
      if (isEdit && offerId) {
        return updateStoreOffer(siteId, offerId, payload)
      }
      return createStoreOffer(siteId, payload)
    },
    onSuccess: (offer) => {
      invalidate()
      toast.success(isEdit ? 'Offer updated' : 'Offer created')
      navigate(siteOffersPath(slug, `combos/${offer._id}`))
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, 'Could not save offer'))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteStoreOffer(siteId, offerId!),
    onSuccess: () => {
      invalidate()
      toast.success('Offer deleted')
      navigate(siteOffersPath(slug, 'combos'))
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, 'Could not delete offer'))
    },
  })

  const applyPickedProducts = async (selectedIds: string[]) => {
    const limited = selectedIds.slice(0, MAX_PRODUCTS)
    if (selectedIds.length > MAX_PRODUCTS) {
      toast.error(`A combo can include up to ${MAX_PRODUCTS} products.`)
    }
    setApplyingProducts(true)
    try {
      const details = await fetchOfferProductsByIds(siteId, limited)
      const byId = new Map(details.map((p) => [p._id, p]))
      setLines(
        limited.map((id) => {
          const live = byId.get(id)
          if (!live) {
            return {
              productId: id,
              name: 'Product',
              price: 0,
              originalPrice: 0,
              missing: true,
            }
          }
          return {
            productId: live._id,
            name: live.name,
            price: live.price,
            originalPrice: lineOriginal(live.price, live.originalPrice),
            image: live.images?.[0],
            ...taxFieldsFrom(live),
          }
        }),
      )
      clearDiscountOverrides()
    } catch {
      toast.error('Could not load selected products')
    } finally {
      setApplyingProducts(false)
    }
  }

  if (isEdit && offerQuery.isPending) {
    return <ScreenLoader label="Loading offer" />
  }

  if (isEdit && offerQuery.isError) {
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

  const saveLabel = isEdit ? 'Save Changes' : 'Create Offer'
  const saveDisabled = !canSave || saveMutation.isPending
  const submitForm = () => saveMutation.mutate()

  return (
    <div className="-mx-6 -mt-6 -mb-16 flex min-h-full flex-1 flex-col bg-page-canvas px-6 pt-6 pb-16 dark:bg-background">
      <div className="page-width mb-[120px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Offers', href: siteOffersPath(slug) },
            { label: 'Combo Offers', href: siteOffersPath(slug, 'combos') },
            { label: isEdit ? 'Edit' : 'New' },
          ]}
        />

        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 flex-1 truncate font-inter text-base font-semibold tracking-tight text-[#111827] sm:text-[22px]">
            {isEdit ? 'Edit combo offer' : 'New combo offer'}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <div ref={headerSaveRef} className="inline-flex shrink-0">
              <Button
                type="button"
                className="gap-2"
                disabled={saveDisabled}
                loading={saveMutation.isPending}
                onClick={submitForm}
              >
                <SaveIcon className="size-4" aria-hidden="true" />
                <span className="sm:hidden">{isEdit ? 'Save' : 'Create'}</span>
                <span className="hidden sm:inline">{saveLabel}</span>
              </Button>
            </div>
            {isEdit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    aria-label="More actions"
                    disabled={saveMutation.isPending || deleteMutation.isPending}
                  >
                    <MoreVerticalIcon className="size-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48 w-auto">
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2Icon className="size-4" aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label className="font-plex text-sm font-medium text-[#4B4B4B]">
              Offer name
            </Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend combo"
              className="h-[52px] rounded-[10px] border-[#E5E5E5] bg-white font-plex text-base font-medium"
            />
          </div>

          <div className="space-y-2">
            <p className="font-plex text-[14px] font-medium text-[#4B4B4B]">
              Products ({lines.length}/{MAX_PRODUCTS})
            </p>

            {applyingProducts ? (
              <div className="flex items-center justify-center rounded-2xl border border-[#E5E5E5] bg-white px-4 py-24">
                <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
              </div>
            ) : lines.length === 0 ? (
              <div className="rounded-2xl border-[1.5px] border-dashed border-[#D1D1D1] bg-white px-4 py-24 text-center">
                <StoreIcon className="mx-auto size-16 text-black" strokeWidth={1.25} />
                <p className="mt-4 font-plex text-[16px] font-semibold text-[#1C274D]">
                  No items added
                </p>
                <Button
                  type="button"
                  className="mt-6 h-9 rounded-full bg-[#264CDE] px-4 font-plex text-[14px] font-medium hover:bg-[#264CDE]/90"
                  onClick={() => setPickerOpen(true)}
                >
                  <PlusIcon className="size-4" />
                  Add Item
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {lines.map((line) => {
                  const url = offerImageUrl(siteId, line.image)
                  const splitRow = discountSplit?.byId[line.productId]
                  const lineBaseAmount = lineBase(line, comboPriceIncludesTax)
                  const discountWarning = discountWarningFor(
                    line.productId,
                    lineBaseAmount,
                  )
                  const linePercent =
                    splitRow && splitRow.basePaise > 0
                      ? (splitRow.discountPaise / splitRow.basePaise) * 100
                      : 0
                  const hasOriginal =
                    line.originalPrice !== line.price ||
                    line.payableOriginalPrice !== line.payablePrice

                  return (
                    <div
                      key={line.productId}
                      className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white"
                    >
                      <div className="flex items-start gap-3 px-3 py-3">
                        <div className="flex size-[52px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F2F2F2]">
                          {url ? (
                            <img
                              src={url}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : (
                            <PackageIcon className="size-5 text-[#8E8E93]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="mb-1 truncate font-inter text-[14px] font-normal text-[#111827]">
                            {line.name || 'Product'}
                          </p>
                          {line.missing ? (
                            <p className="font-plex text-[13px] font-normal text-[#FF3B30]">
                              This product is no longer available
                            </p>
                          ) : (
                            <>
                              <p className="mb-0.5 font-inter text-[14px] font-medium text-[#0B0B0B]">
                                {taxNote(
                                  line.price,
                                  line.taxAmount,
                                  line.gstRate,
                                  line.taxInclusive,
                                  currencySymbol,
                                  taxLabel,
                                )}
                              </p>
                              {hasOriginal ? (
                                <p className="font-inter text-[13px] font-medium text-[#9CA3AF] line-through">
                                  {taxNote(
                                    line.originalPrice,
                                    line.originalTaxAmount,
                                    line.gstRate,
                                    line.taxInclusive,
                                    currencySymbol,
                                    taxLabel,
                                  )}
                                </p>
                              ) : null}
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          className="mt-0.5 shrink-0 text-[#8E8E93] transition hover:text-foreground"
                          aria-label={`Remove ${line.name}`}
                          onClick={() =>
                            setLines((prev) =>
                              prev.filter((p) => p.productId !== line.productId),
                            )
                          }
                        >
                          <XIcon className="size-5" />
                        </button>
                      </div>

                      {!line.missing ? (
                        <>
                          <div className="h-px bg-[#EBEBEB]" />
                          <div className="space-y-1.5 px-3 py-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-plex text-[14px] font-medium text-[#4B4B4B]">
                                Discount:
                              </span>
                              <div
                                className={cn(
                                  'flex min-h-12 w-full max-w-[200px] items-center gap-1 rounded-[10px] border bg-white px-3.5 py-3 sm:w-[200px]',
                                  discountWarning
                                    ? 'border-[#FF3B30]'
                                    : 'border-[#E5E5E5]',
                                )}
                              >
                                <span className="font-plex text-[17px] font-medium text-[#0B0B0B]">
                                  {currencySymbol}
                                </span>
                                <input
                                  value={
                                    discountDrafts[line.productId] ??
                                    (splitRow
                                      ? formatAmountInput(splitRow.discountPaise)
                                      : '')
                                  }
                                  onChange={(e) =>
                                    onDiscountText(line.productId, e.target.value)
                                  }
                                  inputMode="decimal"
                                  placeholder="0"
                                  aria-label={`Discount for ${line.name || 'product'}`}
                                  className="min-w-0 flex-1 bg-transparent font-plex text-[17px] font-medium text-black outline-none placeholder:text-[#999]"
                                />
                              </div>
                            </div>
                            {discountWarning ? (
                              <p className="font-plex text-[12px] font-medium text-[#FF3B30]">
                                {discountWarning}
                              </p>
                            ) : discountSplit &&
                              !discountSplit.feasible &&
                              line.productId in lockedDiscounts ? (
                              <p className="font-plex text-[12px] font-medium text-[#FF3B30]">
                                These discounts can’t add up to the combo price.
                              </p>
                            ) : null}
                          </div>
                          <div className="h-px bg-[#EBEBEB]" />
                          <div className="flex items-center justify-between gap-2.5 px-3 py-3 max-sm:gap-2 max-sm:py-2.5">
                            <p className="min-w-0 flex-1 font-inter text-[14px] leading-[18px] font-medium text-[#0B0B0B] max-sm:text-[13px] max-sm:leading-4">
                              Combo Price:{' '}
                              {splitRow
                                ? afterDiscountNote(
                                    line,
                                    splitRow.keptPaise,
                                    comboPriceIncludesTax,
                                    currencySymbol,
                                    taxLabel,
                                  )
                                : '—'}
                            </p>
                            {linePercent > 0 ? (
                              <span className="shrink-0 font-inter text-[15px] leading-[18px] font-medium text-[#1F4ACC] max-sm:text-[13px] max-sm:leading-4">
                                {formatPercent(linePercent)}% OFF
                              </span>
                            ) : null}
                          </div>
                        </>
                      ) : null}
                    </div>
                  )
                })}

                {lines.length < MAX_PRODUCTS ? (
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-[#D4D4D4] bg-white px-6 py-3 font-plex text-[15px] font-medium text-[#206CE0] transition hover:bg-zinc-50"
                  >
                    <span className="flex size-[18px] items-center justify-center rounded-full border-[1.5px] border-[#206CE0]">
                      <PlusIcon className="size-2.5" />
                    </span>
                    Add More Products
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {lines.length > 0 ? (
            <>
              <div className="space-y-1 border-b border-dashed border-[#B0B0B0] pb-5">
                <p className="font-inter text-sm font-semibold text-[#4B4B4B]">
                  Total Price (Without Discounts)
                </p>
                <p className="font-inter text-[21px] font-semibold text-black">
                  {formatOfferRupee(totalPrice, currencySymbol)}
                </p>
                {totalGst > 0 ? (
                  <p className="font-inter text-[13px] font-medium text-[#4B4B4B]">
                    (Incl. {formatOfferRupee(totalGst, currencySymbol)} {taxLabel})
                  </p>
                ) : null}
              </div>

              <div className="space-y-2.5">
                <p className="font-inter text-sm font-semibold text-[#4B4B4B]">
                  Combo Price
                </p>
                <div className="flex items-center gap-1.5 rounded-xl border border-[#E5E5E5] bg-white px-3 py-2.5">
                  <span className="font-inter text-lg font-semibold text-[#1F4ACC]">
                    {currencySymbol}
                  </span>
                  <input
                    value={comboPriceText}
                    onChange={(e) => onComboPriceChange(e.target.value)}
                    inputMode="decimal"
                    placeholder="0"
                    aria-label="Combo price"
                    className="min-w-0 flex-1 bg-transparent font-inter text-lg font-semibold text-black outline-none placeholder:text-[#999]"
                  />
                </div>

                {taxSettings?.gstEnabled ? (
                  <div className="space-y-2">
                    <Label htmlFor="combo-tax-includes">Price includes</Label>
                    <Select
                      value={comboPriceIncludesTax ? 'including' : 'excluding'}
                      onValueChange={(value) =>
                        onComboPriceIncludesTax(value === 'including')
                      }
                    >
                      <SelectTrigger
                        id="combo-tax-includes"
                        className="h-11 w-full data-[size=default]:h-11"
                      >
                        <SelectValue placeholder="Select tax inclusion" />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        side="bottom"
                        align="start"
                        sideOffset={4}
                        className="w-[var(--radix-select-trigger-width)]"
                      >
                        <SelectItem value="excluding" className="py-2.5">
                          Excluding Tax
                        </SelectItem>
                        <SelectItem value="including" className="py-2.5">
                          Including Tax
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                {comboPriceText.trim() !== '' && !comboPriceValid ? (
                  <p className="text-xs text-destructive">
                    {comboPriceIncludesTax
                      ? `Combo price can’t be more than ${formatOfferRupee(priceBasisTotal, currencySymbol)} (selling total).`
                      : `Combo price can’t be more than ${formatOfferRupee(priceBasisTotal, currencySymbol)} (total before tax).`}
                  </p>
                ) : null}
                {comboPriceValid && discountSplit && !discountSplit.feasible ? (
                  <p className="text-xs text-destructive">
                    These discounts cannot add up to the collective price.
                  </p>
                ) : null}

                {discountAmount != null ||
                customerPaysPaise != null ||
                (comboPriceIncludesTax && comboPriceValid) ? (
                  <div className="space-y-2 rounded-xl border border-[#D0D0D0] px-3.5 py-3.5">
                    {discountAmount != null ? (
                      <div className="flex items-start gap-2">
                        <span className="font-inter text-sm font-medium text-[#1F4ACC]">
                          –
                        </span>
                        <p className="font-inter text-sm font-medium text-[#1F4ACC]">
                          Discount {formatOfferRupee(discountAmount, currencySymbol)}
                          {!comboPriceIncludesTax ? ' before tax' : ''}
                          {discountPercent != null
                            ? ` (${formatPercent(discountPercent)}% OFF)`
                            : ''}
                        </p>
                      </div>
                    ) : null}
                    {customerPaysPaise != null ? (
                      <div className="flex items-start gap-2">
                        <span className="font-inter text-sm text-[#4B4B4B]">–</span>
                        <p className="font-inter text-sm text-[#4B4B4B]">
                          Customer pays{' '}
                          <span className="font-semibold text-[#0B0B0B]">
                            {formatOfferRupee(customerPaysPaise / 100, currencySymbol)}
                            {taxSettings?.gstEnabled ? ` including ${taxLabel}` : ''}
                          </span>
                        </p>
                      </div>
                    ) : comboPriceIncludesTax && comboPriceValid ? (
                      <div className="flex items-start gap-2">
                        <span className="font-inter text-sm text-[#4B4B4B]">–</span>
                        <p className="font-inter text-sm text-[#4B4B4B]">
                          Customer pays{' '}
                          <span className="font-semibold text-[#0B0B0B]">
                            {formatOfferRupee(comboPrice, currencySymbol)}
                            {taxSettings?.gstEnabled ? ` including ${taxLabel}` : ''}
                          </span>
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
            <div className="border-b border-[#EBEBEB] px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-plex text-sm font-medium text-[#111827]">
                  This offer has limited stock
                </p>
                <Switch
                  checked={hasLimitedStock}
                  onCheckedChange={(value) => {
                    setHasLimitedStock(value)
                    if (!value) {
                      setMaxOrderText('')
                      setMaxPerOrderText('')
                    }
                  }}
                />
              </div>
              {hasLimitedStock ? (
                <div className="mt-4 space-y-3">
                  <div className="space-y-1.5">
                    <Label className="font-plex text-sm text-[#4B4B4B]">
                      Total combo quantity
                    </Label>
                    <Input
                      inputMode="numeric"
                      value={maxOrderText}
                      onChange={(e) => setMaxOrderText(e.target.value)}
                      placeholder="No limit"
                      className="h-[52px] rounded-[10px] border-[#E5E5E5]"
                    />
                    {maxOrderQuantity === 'invalid' ? (
                      <p className="text-xs text-destructive">
                        Enter a whole number of at least 1.
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="font-plex text-sm text-[#4B4B4B]">
                      Per order limit
                    </Label>
                    <Input
                      inputMode="numeric"
                      value={maxPerOrderText}
                      onChange={(e) => setMaxPerOrderText(e.target.value)}
                      placeholder="No limit"
                      className="h-[52px] rounded-[10px] border-[#E5E5E5]"
                    />
                    <p className="font-plex text-[13px] text-[#8E8E93]">
                      Leave blank if there is no per order quantity limit
                    </p>
                    {maxPerOrder === 'invalid' ? (
                      <p className="text-xs text-destructive">
                        Enter a whole number of at least 1.
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="border-b border-[#EBEBEB] px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-plex text-sm font-medium text-[#111827]">
                  This offer has a start date
                </p>
                <Switch
                  checked={hasStartDate}
                  onCheckedChange={(value) => {
                    setHasStartDate(value)
                    if (!value) setStartsAt(null)
                  }}
                />
              </div>
              {hasStartDate ? (
                <div className="mt-4">
                  <Input
                    type="datetime-local"
                    value={toLocalInputValue(startsAt)}
                    onChange={(e) =>
                      setStartsAt(fromLocalInputValue(e.target.value))
                    }
                    className="h-[52px] rounded-[10px] border-[#E5E5E5]"
                  />
                </div>
              ) : null}
            </div>

            <div className="px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-plex text-sm font-medium text-[#111827]">
                  This offer has an end date
                </p>
                <Switch
                  checked={hasEndDate}
                  onCheckedChange={(value) => {
                    setHasEndDate(value)
                    if (!value) {
                      setEndsAt(null)
                      setShowEndCountdown(false)
                    }
                  }}
                />
              </div>
              {hasEndDate ? (
                <div className="mt-4 space-y-4">
                  <Input
                    type="datetime-local"
                    value={toLocalInputValue(endsAt)}
                    onChange={(e) =>
                      setEndsAt(fromLocalInputValue(e.target.value))
                    }
                    className="h-[52px] rounded-[10px] border-[#E5E5E5]"
                  />
                  <div
                    className={cn(
                      'flex items-center justify-between gap-3',
                      !endsAt && 'opacity-50',
                    )}
                  >
                    <div>
                      <p className="font-plex text-sm text-[#111827]">
                        Show offer end countdown in storefront
                      </p>
                      <p className="font-plex text-[13px] text-[#8E8E93]">
                        Set an end date first to enable this.
                      </p>
                    </div>
                    <Switch
                      checked={showEndCountdown && endsAt != null}
                      disabled={!endsAt}
                      onCheckedChange={setShowEndCountdown}
                    />
                  </div>
                  {!datesValid ? (
                    <p className="text-xs text-destructive">
                      End must be after the start.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saveDisabled}
        loading={saveMutation.isPending}
        label={saveLabel}
        onSave={submitForm}
      />

      <CouponScopePicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="Select products"
        siteId={siteId}
        items={pickerProducts}
        selectedIds={lines.map((line) => line.productId)}
        loading={productsFetching}
        itemKind="product"
        maxSelection={MAX_PRODUCTS}
        onDone={(ids) => {
          setPickerOpen(false)
          void applyPickedProducts(ids)
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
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

export default OfferFormSection

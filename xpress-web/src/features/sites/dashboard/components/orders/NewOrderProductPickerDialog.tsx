import { useEffect, useMemo, useState } from 'react'
import { ChevronDownIcon, ChevronRightIcon, MinusIcon, PlusIcon, SearchIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { useInAppSaleCatalog } from '../../hooks/useInAppSaleCatalog'
import {
  cartItemsToCustomPrices,
  cartItemsToQuantities,
} from '../../lib/in-app-sale/cart-helpers'
import type { InAppSaleProduct } from '@/features/sites/lib/in-app-sale/in-app-sale-product'
import {
  buildCartLineKey,
  findLineKeyToDecrease,
  formatRemainingStockLabel,
  getProductCustomisationLabel,
  getProductPurchaseLines,
  getRemainingStock,
  getSelectedQuantityForBaseLine,
  isUnlimitedStock,
  productHasVisibleOptions,
  productRequiresCustomisation,
  productSupportsCustomisation,
  UNCATEGORISED_CATEGORY_ID,
  type ProductPurchaseLine,
} from '../../lib/in-app-sale/product-stock'
import type { InAppSaleCartItem } from '@/features/sites/api/in-app-sale.types'
import { deepEqual } from '@/lib/deep-equal'
import { formatCurrency } from '../../lib/store-dashboard.utils'
import { NewOrderProductCustomisationDialog } from './NewOrderProductCustomisationDialog'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

type NewOrderProductPickerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  cartItems?: InAppSaleCartItem[]
  loading?: boolean
  onProceed: (
    selections: Record<string, number>,
    customPrices: Record<string, number | null>,
    findProduct: (productId: string) => InAppSaleProduct | undefined,
  ) => Promise<{ ok: boolean; error?: string }>
}

export const NewOrderProductPickerDialog = ({
  open,
  onOpenChange,
  siteId,
  cartItems,
  loading,
  onProceed,
}: NewOrderProductPickerDialogProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const catalog = useInAppSaleCatalog(open ? siteId : undefined)
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({})
  const [customPrices, setCustomPrices] = useState<Record<string, number | null>>({})
  const [activeCustomPriceEditorKey, setActiveCustomPriceEditorKey] = useState<string | null>(null)
  const [customPriceInputValues, setCustomPriceInputValues] = useState<Record<string, string>>({})
  const [customisationTarget, setCustomisationTarget] = useState<{
    lineKey: string
    product: InAppSaleProduct
  } | null>(null)
  const [proceeding, setProceeding] = useState(false)

  const cartQuantities = useMemo(() => cartItemsToQuantities(cartItems), [cartItems])
  const cartCustomPrices = useMemo(() => cartItemsToCustomPrices(cartItems), [cartItems])

  useEffect(() => {
    if (!open) {
      catalog.setSearchQuery('')
      return
    }
    setSelectedQuantities(cartQuantities)
    setCustomPrices(cartCustomPrices)
  }, [open, cartQuantities, cartCustomPrices, catalog.setSearchQuery])

  const applyQuantityChange = (lineKey: string, product: InAppSaleProduct, change: number) => {
    const line = getProductPurchaseLines(product).find((entry) => entry.lineKey === lineKey)
    if (!line || loading) return

    setSelectedQuantities((prev) => {
      const isDecrease = change < 0
      const resolvedLineKey = isDecrease
        ? findLineKeyToDecrease(line.lineKey, prev) || line.lineKey
        : lineKey
      const currentQty = prev[resolvedLineKey] || 0
      const totalSelectedForLine = getSelectedQuantityForBaseLine(line.lineKey, prev)
      const nextTotal = totalSelectedForLine + change

      if (nextTotal < 0 || nextTotal > line.maxStock) return prev

      const nextQty = Math.min(Math.max(0, currentQty + change), line.maxStock)
      if (nextQty === currentQty) return prev

      if (nextQty === 0) {
        const updated = { ...prev }
        delete updated[resolvedLineKey]
        return updated
      }

      return { ...prev, [resolvedLineKey]: nextQty }
    })
  }

  const handleQuantityChange = (lineKey: string, product: InAppSaleProduct, change: number) => {
    if (change > 0 && productSupportsCustomisation(product)) {
      setCustomisationTarget({ lineKey, product })
      return
    }
    applyQuantityChange(lineKey, product, change)
  }

  const handleCustomisationSubmit = (customisation: string) => {
    if (!customisationTarget) return
    const { lineKey, product } = customisationTarget
    const line = getProductPurchaseLines(product).find((entry) => entry.lineKey === lineKey)
    if (!line) return

    const resolvedLineKey = buildCartLineKey(product._id, line.optionSlug, customisation)
    setSelectedQuantities((prev) => {
      const totalSelectedForLine = getSelectedQuantityForBaseLine(line.lineKey, prev)
      if (totalSelectedForLine >= line.maxStock) return prev
      const currentQty = prev[resolvedLineKey] || 0
      return { ...prev, [resolvedLineKey]: currentQty + 1 }
    })
    setCustomisationTarget(null)
  }

  const handleCustomisationSkip = () => {
    if (!customisationTarget) return
    if (productRequiresCustomisation(customisationTarget.product)) return
    applyQuantityChange(customisationTarget.lineKey, customisationTarget.product, 1)
    setCustomisationTarget(null)
  }

  const selectedItemCount = useMemo(
    () => Object.values(selectedQuantities).reduce((sum, quantity) => sum + quantity, 0),
    [selectedQuantities],
  )

  const hasChanges =
    !deepEqual(selectedQuantities, cartQuantities) ||
    !deepEqual(customPrices, cartCustomPrices)

  const handleProceed = async () => {
    setProceeding(true)
    const result = await onProceed(selectedQuantities, customPrices, catalog.findProduct)
    setProceeding(false)
    if (result.ok) {
      onOpenChange(false)
    } else {
      toast.error(result.error ?? 'Could not update cart')
    }
  }

  const openCustomPriceEditor = (lineKey: string, listPrice: number) => {
    setCustomPriceInputValues((prev) => ({
      ...prev,
      [lineKey]: String(customPrices[lineKey] ?? listPrice),
    }))
    setActiveCustomPriceEditorKey(lineKey)
  }

  const commitCustomPrice = (lineKey: string, listPrice: number) => {
    const inputValue = customPriceInputValues[lineKey] ?? String(customPrices[lineKey] ?? listPrice)
    const price = parseFloat(inputValue)
    if (!inputValue.trim() || Number.isNaN(price) || price <= 0 || price === listPrice) {
      setCustomPrices((prev) => {
        // null = explicit clear so Proceed resets an existing cart override
        if (prev[lineKey] != null || cartCustomPrices[lineKey] != null) {
          return { ...prev, [lineKey]: null }
        }
        const updated = { ...prev }
        delete updated[lineKey]
        return updated
      })
    } else {
      setCustomPrices((prev) => ({ ...prev, [lineKey]: price }))
    }
    setActiveCustomPriceEditorKey(null)
  }

  const renderCustomPriceBlock = (lineKey: string, listPrice: number) => {
    const isEditingPrice = activeCustomPriceEditorKey === lineKey
    const customPrice = customPrices[lineKey]
    const hasCustomPrice = customPrice != null && customPrice !== listPrice

    if (isEditingPrice) {
      return (
        <div className="flex items-center gap-1">
          <span className="text-sm text-foreground">{currencySymbol}</span>
          <Input
            className="h-8 w-24"
            value={customPriceInputValues[lineKey] ?? String(customPrice ?? listPrice)}
            onChange={(e) =>
              setCustomPriceInputValues((prev) => ({
                ...prev,
                [lineKey]: e.target.value,
              }))
            }
            onBlur={() => commitCustomPrice(lineKey, listPrice)}
            autoFocus
          />
        </div>
      )
    }

    if (hasCustomPrice) {
      return (
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground line-through">
            {currencySymbol}{formatCurrency(listPrice)}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-medium tabular-nums text-foreground">
              {currencySymbol}{formatCurrency(customPrice)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={() => openCustomPriceEditor(lineKey, listPrice)}
            >
              Edit custom price
            </Button>
          </div>
        </div>
      )
    }

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm tabular-nums text-foreground">{currencySymbol}{formatCurrency(listPrice)}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-muted-foreground"
          onClick={() => openCustomPriceEditor(lineKey, listPrice)}
        >
          Custom price
        </Button>
      </div>
    )
  }

  const renderQtyControls = (
    product: InAppSaleProduct,
    line: ProductPurchaseLine,
    totalForBase: number,
    remaining: number,
  ) => (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={loading || line.isOutOfStock || totalForBase <= 0}
        onClick={() => handleQuantityChange(line.lineKey, product, -1)}
      >
        <MinusIcon aria-hidden="true" />
      </Button>
      <span className="w-6 text-center text-sm tabular-nums">{totalForBase}</span>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={loading || line.isOutOfStock || remaining <= 0}
        onClick={() => handleQuantityChange(line.lineKey, product, 1)}
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  )

  const renderStockLabel = (line: ProductPurchaseLine, remaining: number) => {
    if (isUnlimitedStock(line.maxStock) && !line.isOutOfStock) return null
    return (
      <p
        className={`text-xs ${
          line.isOutOfStock || remaining <= 0 ? 'text-destructive' : 'text-muted-foreground'
        }`}
      >
        {formatRemainingStockLabel(remaining)}
      </p>
    )
  }

  const renderProductLines = (product: InAppSaleProduct) => {
    const lines = getProductPurchaseLines(product)
    const imageUrl = product.images?.[0] ? getSiteAssetUrl(siteId, product.images[0]) : ''
    const listPrice = product.price
    const showOptions = productHasVisibleOptions(product)
    const isDigital = Boolean(product.isDigital)
    const isCustomisable = productSupportsCustomisation(product)
    const primaryLine = !showOptions ? lines[0] : undefined
    const primaryTotal = primaryLine
      ? getSelectedQuantityForBaseLine(primaryLine.lineKey, selectedQuantities)
      : 0
    const primaryRemaining = primaryLine
      ? getRemainingStock(primaryLine.maxStock, primaryTotal)
      : 0

    return (
      <div
        key={product._id}
        className={showOptions ? 'space-y-3 px-4 py-3' : 'px-4 py-3'}
      >
        <div className="flex gap-3">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt=""
              className="size-12 shrink-0 rounded-md border border-border object-cover"
            />
          ) : (
            <div className="size-12 shrink-0 rounded-md border border-border bg-muted" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium text-foreground">{product.name}</p>
            {isDigital || isCustomisable ? (
              <div className="flex flex-wrap gap-2">
                {isDigital ? (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-600">
                    Digital
                  </span>
                ) : null}
                {isCustomisable ? (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                    Customisable
                  </span>
                ) : null}
              </div>
            ) : null}
            {primaryLine ? renderCustomPriceBlock(primaryLine.lineKey, listPrice) : null}
          </div>
          {primaryLine ? (
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {renderStockLabel(primaryLine, primaryRemaining)}
              {renderQtyControls(product, primaryLine, primaryTotal, primaryRemaining)}
            </div>
          ) : null}
        </div>

        {showOptions ? (
          <div className="space-y-2 border-t border-border pt-2">
            <p className="text-xs font-medium text-muted-foreground">
              {product.productOptionTitle?.trim() || 'Options'}
            </p>
            {lines.map((line) => {
              const totalForBase = getSelectedQuantityForBaseLine(line.lineKey, selectedQuantities)
              const remaining = getRemainingStock(line.maxStock, totalForBase)

              return (
                <div
                  key={line.lineKey}
                  className="flex items-start justify-between gap-3 px-1 py-1.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm text-foreground">{line.optionTitle || 'Option'}</p>
                    {renderCustomPriceBlock(line.lineKey, listPrice)}
                    {renderStockLabel(line, remaining)}
                  </div>
                  {renderQtyControls(product, line, totalForBase, remaining)}
                </div>
              )
            })}
          </div>
        ) : null}
      </div>
    )
  }

  const sections = useMemo(() => {
    const items: Array<{ id: string; title: string; products: InAppSaleProduct[] }> = []
    for (const category of catalog.categories) {
      const products = catalog.getFilteredProductsForCategory(category._id)
      if (products.length > 0) {
        items.push({ id: category._id, title: category.title, products })
      }
    }
    const uncategorised = catalog.getFilteredProductsForCategory(UNCATEGORISED_CATEGORY_ID)
    if (uncategorised.length > 0) {
      items.push({ id: UNCATEGORISED_CATEGORY_ID, title: 'Uncategorised', products: uncategorised })
    }
    return items
  }, [catalog])

  const hasSearchQuery = Boolean(catalog.searchQuery.trim())
  const showEmptyList = !catalog.isLoading && !catalog.isError && sections.length === 0

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add products</DialogTitle>
            <DialogDescription>Select products, variants, and quantities for this order.</DialogDescription>
          </DialogHeader>

          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={catalog.searchQuery}
              onChange={(e) => catalog.setSearchQuery(e.target.value)}
              placeholder="Search by name or product code…"
              className="pl-9"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
            {catalog.isLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                Loading products…
              </div>
            ) : catalog.isError ? (
              <div className="flex flex-col items-center justify-center gap-3 py-10 px-4 text-center">
                <p className="text-sm text-destructive">
                  {catalog.error instanceof Error
                    ? catalog.error.message
                    : 'Could not load products'}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={() => void catalog.refetch()}>
                  Retry
                </Button>
              </div>
            ) : showEmptyList ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                {hasSearchQuery ? 'No products found' : 'No products available'}
              </div>
            ) : (
              sections.map((section) => {
                const expanded =
                  catalog.expandedCategories.has(section.id) || hasSearchQuery
                return (
                  <div key={section.id} className="border-b border-border last:border-b-0">
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left hover:bg-muted/50"
                      onClick={() => catalog.toggleCategory(section.id)}
                    >
                      {expanded ? (
                        <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="text-sm font-medium text-foreground">{section.title}</span>
                      <span className="text-xs text-muted-foreground">({section.products.length})</span>
                    </button>
                    {expanded ? (
                      <div className="divide-y divide-border border-t border-border">
                        {section.products.map((product) => renderProductLines(product))}
                      </div>
                    ) : null}
                  </div>
                )
              })
            )}
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {selectedItemCount} item{selectedItemCount === 1 ? '' : 's'} selected
            </p>
            <div className="flex flex-1 gap-2 sm:flex-none">
              <Button
                type="button"
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1 sm:flex-none"
                disabled={!hasChanges || proceeding || loading}
                onClick={() => void handleProceed()}
              >
                {proceeding ? 'Updating…' : 'Proceed'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NewOrderProductCustomisationDialog
        open={customisationTarget != null}
        onOpenChange={(next) => {
          if (!next) setCustomisationTarget(null)
        }}
        productName={customisationTarget?.product.name ?? ''}
        label={
          customisationTarget
            ? getProductCustomisationLabel(customisationTarget.product)
            : 'Customization'
        }
        required={
          customisationTarget ? productRequiresCustomisation(customisationTarget.product) : false
        }
        onConfirm={handleCustomisationSubmit}
        onSkip={customisationTarget && !productRequiresCustomisation(customisationTarget.product) ? handleCustomisationSkip : undefined}
      />
    </>
  )
}

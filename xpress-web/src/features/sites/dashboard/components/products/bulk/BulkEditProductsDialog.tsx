import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { sanitizeDecimalInput, sanitizeIntegerInput } from '@/features/sites/lib/new-product-form'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { useCategories } from '../../../hooks/useCategories'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'
import {
  hasOptionLevelInventory,
  type BulkEditValues,
  type BulkProduct,
} from '../../../lib/product-bulk'

type BulkEditProductsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  products: BulkProduct[]
  unpublished: boolean
  submitting: boolean
  onSubmit: (values: BulkEditValues) => void
}

function isNonNegativeAmount(value: string) {
  return value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0
}

const emptyForm = {
  priceEnabled: false,
  originalPriceEnabled: false,
  stockEnabled: false,
  categoryEnabled: false,
  price: '',
  originalPrice: '',
  stock: '',
  categoryId: '',
  categoryMode: 'add' as 'add' | 'remove',
}

export const BulkEditProductsDialog = ({
  open,
  onOpenChange,
  siteId,
  products,
  unpublished,
  submitting,
  onSubmit,
}: BulkEditProductsDialogProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  const [form, setForm] = useState(emptyForm)
  const [categorySearch, setCategorySearch] = useState('')
  const categoryPickerRef = useRef<HTMLDivElement>(null)
  const debouncedCategorySearch = useDebouncedValue(categorySearch.trim(), 300)
  const { data: categoriesData, isPending: categoriesPending } = useCategories(
    siteId,
    { limit: 100, search: debouncedCategorySearch },
    open && !unpublished,
  )
  const categories = categoriesData?.categories ?? []
  const showCategoryPicker =
    form.categoryEnabled && (categories.length > 0 || Boolean(categorySearch))

  useLayoutEffect(() => {
    categoryPickerRef.current?.scrollIntoView({ block: 'end' })
  }, [showCategoryPicker])

  const stockNote = useMemo(() => {
    const digitalCount = products.filter((product) => product.isDigital).length
    const optionCount = products.filter((product) => hasOptionLevelInventory(product)).length

    const parts: string[] = []
    if (digitalCount > 0) {
      parts.push(
        `${digitalCount} digital ${digitalCount === 1 ? 'product' : 'products'} cannot have stock updated`,
      )
    }
    if (optionCount > 0) {
      parts.push(
        `${optionCount} ${optionCount === 1 ? 'product uses' : 'products use'} option-level inventory, so a product-level quantity cannot be applied`,
      )
    }
    return parts.join('. ')
  }, [products])

  const allStockInapplicable =
    products.length > 0 &&
    products.every(
      (product) => product.isDigital || hasOptionLevelInventory(product),
    )

  const handleSubmit = () => {
    const values: BulkEditValues = {}
    if (form.priceEnabled) {
      if (!isNonNegativeAmount(form.price)) return
      values.price = Number(form.price)
    }
    if (form.originalPriceEnabled) {
      if (!isNonNegativeAmount(form.originalPrice)) return
      values.originalPrice = Number(form.originalPrice)
    }
    if (form.stockEnabled && !allStockInapplicable) {
      const stock = Number(form.stock)
      if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) return
      values.stock = stock
    }
    if (form.categoryEnabled && !unpublished && form.categoryId) {
      values.categoryId = form.categoryId
      values.categoryMode = form.categoryMode
    }
    if (
      values.price == null &&
      values.originalPrice == null &&
      values.stock == null &&
      !values.categoryId
    ) {
      return
    }
    onSubmit(values)
  }

  const priceInvalid = form.priceEnabled && !isNonNegativeAmount(form.price)
  const originalPriceInvalid =
    form.originalPriceEnabled && !isNonNegativeAmount(form.originalPrice)
  const stockInvalid =
    form.stockEnabled &&
    !allStockInapplicable &&
    (form.stock === '' || !Number.isInteger(Number(form.stock)) || Number(form.stock) < 0)
  const categoryInvalid = form.categoryEnabled && !unpublished && !form.categoryId
  const stockUsable = form.stockEnabled && !allStockInapplicable
  const noneEnabled =
    !form.priceEnabled &&
    !form.originalPriceEnabled &&
    !stockUsable &&
    (!form.categoryEnabled || unpublished)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-2">
          <DialogTitle>Bulk edit</DialogTitle>
          <DialogDescription>
            {`Choose the fields to change. The same values are applied to ${products.length} ${
              products.length === 1 ? 'product' : 'products'
            }.`}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-3">
          <Field>
            <div className="flex items-start gap-3">
              <Checkbox
                id="bulk-edit-price"
                checked={form.priceEnabled}
                disabled={submitting}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, priceEnabled: checked === true }))
                }
              />
              <div className="min-w-0 flex-1 space-y-2">
                <FieldLabel htmlFor="bulk-edit-price">Price</FieldLabel>
                {form.priceEnabled ? (
                  <div className="flex items-center gap-2">
                    <span className="font-inter text-sm text-muted-foreground">
                      {currencySymbol}
                    </span>
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={form.price}
                      disabled={submitting}
                      placeholder="0"
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          price: sanitizeDecimalInput(event.target.value),
                        }))
                      }
                      aria-invalid={priceInvalid}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </Field>

          <Field>
            <div className="flex items-start gap-3">
              <Checkbox
                id="bulk-edit-original-price"
                checked={form.originalPriceEnabled}
                disabled={submitting}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, originalPriceEnabled: checked === true }))
                }
              />
              <div className="min-w-0 flex-1 space-y-2">
                <FieldLabel htmlFor="bulk-edit-original-price">Compare-at price</FieldLabel>
                <FieldDescription>
                  Shown as the original price with a strikethrough when it is higher than the
                  selling price.
                </FieldDescription>
                {form.originalPriceEnabled ? (
                  <div className="flex items-center gap-2">
                    <span className="font-inter text-sm text-muted-foreground">
                      {currencySymbol}
                    </span>
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={form.originalPrice}
                      disabled={submitting}
                      placeholder="0"
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          originalPrice: sanitizeDecimalInput(event.target.value),
                        }))
                      }
                      aria-invalid={originalPriceInvalid}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </Field>

          <Field>
            <div className="flex items-start gap-3">
              <Checkbox
                id="bulk-edit-stock"
                checked={form.stockEnabled}
                disabled={submitting || allStockInapplicable}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, stockEnabled: checked === true }))
                }
              />
              <div className="min-w-0 flex-1 space-y-2">
                <FieldLabel htmlFor="bulk-edit-stock">Stock quantity</FieldLabel>
                {stockNote ? <FieldDescription>{stockNote}.</FieldDescription> : null}
                {allStockInapplicable ? (
                  <FieldDescription>
                    None of the selected products can use a product-level stock quantity.
                  </FieldDescription>
                ) : null}
                {form.stockEnabled && !allStockInapplicable ? (
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={form.stock}
                    disabled={submitting}
                    placeholder="0"
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        stock: sanitizeIntegerInput(event.target.value),
                      }))
                    }
                    aria-invalid={stockInvalid}
                  />
                ) : null}
              </div>
            </div>
          </Field>

          {unpublished ? null : (
            <Field>
              <div className="flex items-start gap-3">
                <Checkbox
                  id="bulk-edit-category"
                  checked={form.categoryEnabled}
                  disabled={
                    submitting ||
                    (!categoriesPending && categories.length === 0 && !categorySearch)
                  }
                  onCheckedChange={(checked) =>
                    setForm((prev) => ({ ...prev, categoryEnabled: checked === true }))
                  }
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <FieldLabel htmlFor="bulk-edit-category">Category</FieldLabel>
                  {categoriesPending && !categorySearch ? (
                    <FieldDescription>Loading categories…</FieldDescription>
                  ) : !categoriesPending && categories.length === 0 && !categorySearch ? (
                    <FieldDescription>Create a category before changing membership.</FieldDescription>
                  ) : null}
                  {showCategoryPicker && !form.categoryId ? (
                    <FieldDescription>Choose a category to apply.</FieldDescription>
                  ) : null}
                  {showCategoryPicker ? (
                    <div ref={categoryPickerRef} className="space-y-2">
                      <div className="relative">
                        <SearchIcon
                          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          value={categorySearch}
                          onChange={(event) => setCategorySearch(event.target.value)}
                          placeholder="Search categories"
                          className="pl-9"
                          disabled={submitting}
                          aria-label="Search categories"
                        />
                      </div>
                      {categories.length === 0 ? (
                        <FieldDescription>No categories match that search.</FieldDescription>
                      ) : (
                        <>
                          <Select
                            value={form.categoryMode}
                            onValueChange={(value) =>
                              setForm((prev) => ({
                                ...prev,
                                categoryMode: value === 'remove' ? 'remove' : 'add',
                              }))
                            }
                            disabled={submitting}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="add">Add to category</SelectItem>
                              <SelectItem value="remove">Remove from category</SelectItem>
                            </SelectContent>
                          </Select>
                          <Select
                            value={form.categoryId || undefined}
                            onValueChange={(value) =>
                              setForm((prev) => ({ ...prev, categoryId: value }))
                            }
                            disabled={submitting}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Choose a category" />
                            </SelectTrigger>
                            <SelectContent>
                              {categories.map((category) => (
                                <SelectItem key={category._id} value={category._id}>
                                  {category.title}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            </Field>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={
              submitting ||
              noneEnabled ||
              priceInvalid ||
              originalPriceInvalid ||
              stockInvalid ||
              categoryInvalid
            }
          >
            {submitting ? 'Saving…' : 'Apply'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

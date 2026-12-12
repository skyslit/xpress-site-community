import { useState } from 'react'
import { toast } from 'sonner'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { getProductDisplayStock } from '@/features/sites/lib/product-stock'
import { useUpdateProductStock } from '../../../hooks/useProducts'
import type { ProductDetail } from '../../../lib/product-detail'

type AddStockDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  product: ProductDetail
  siteId: string
}

function buildVariantInputs(product: ProductDetail): Record<string, string> {
  const initial: Record<string, string> = {}
  product.productOptions?.forEach((opt) => {
    initial[opt.slug] = String(opt.stock ?? 0)
  })
  return initial
}

function getSimpleStockInputValue(product: ProductDetail): string {
  return String(getProductDisplayStock(product))
}

export const AddStockDialog = ({ open, onOpenChange, product, siteId }: AddStockDialogProps) => {
  const hasVariants = Boolean(product.hasProductOptions && product.productOptions?.length)
  const updateStockMutation = useUpdateProductStock(siteId)
  const [stockToAdd, setStockToAdd] = useState(() => getSimpleStockInputValue(product))
  const [variantInputs, setVariantInputs] = useState<Record<string, string>>(() =>
    buildVariantInputs(product),
  )

  const resetForm = () => {
    setStockToAdd(getSimpleStockInputValue(product))
    setVariantInputs(buildVariantInputs(product))
  }

  const handleOpenChange = (next: boolean) => {
    if (next) {
      resetForm()
      onOpenChange(true)
      return
    }
    onOpenChange(false)
    resetForm()
  }

  const handleSubmit = async () => {
    try {
      if (hasVariants && product.productOptions) {
        const updatedOptions = product.productOptions.map((option) => {
          const stock = Number(variantInputs[option.slug] || '0') || 0
          return {
            ...option,
            stock,
            inStock: stock > 0,
          }
        })

        await updateStockMutation.mutateAsync({
          productId: product._id,
          productOptions: updatedOptions,
          inStock: updatedOptions.some((opt) => opt.stock > 0),
        })
      } else {
        // Options off: stock lives on the default/first option (root stockCount is unused).
        const stock = Number(stockToAdd || '0') || 0
        const existingOptions = product.productOptions ?? []
        const updatedOptions =
          existingOptions.length > 0
            ? existingOptions.map((option, index) =>
                index === 0
                  ? { ...option, stock, inStock: stock > 0 }
                  : option,
              )
            : [
                {
                  slug: 'default',
                  title: 'default',
                  stock,
                  inStock: stock > 0,
                },
              ]

        await updateStockMutation.mutateAsync({
          productId: product._id,
          productOptions: updatedOptions,
          inStock: stock > 0,
        })
      }

      toast.success('Stock updated')
      handleOpenChange(false)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not update stock'))
    }
  }

  const submitting = updateStockMutation.isPending

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-2">
          <DialogTitle>Add stock</DialogTitle>
          <DialogDescription>
            {hasVariants
              ? 'Set stock quantity for each variant.'
              : 'Set the total stock quantity for this product.'}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-2">
          {hasVariants && product.productOptions ? (
            product.productOptions.map((option) => (
              <Field key={option.slug}>
                <FieldLabel>{option.title}</FieldLabel>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={variantInputs[option.slug] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '')
                    setVariantInputs((prev) => ({ ...prev, [option.slug]: val }))
                  }}
                  placeholder="0"
                />
              </Field>
            ))
          ) : (
            <Field>
              <FieldLabel>Stock quantity</FieldLabel>
              <Input
                type="text"
                inputMode="numeric"
                value={stockToAdd}
                onChange={(e) => setStockToAdd(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
              />
            </Field>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : 'Add stock'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

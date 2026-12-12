import { useEffect, useState } from 'react'
import { CheckIcon, SearchIcon } from 'lucide-react'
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
import { cn } from '@/lib/utils'
import type { CollectionProduct } from '@/features/sites/api/collections.schemas'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import {
  useInstagramCatalogProducts,
  useLinkedProductsByIds,
} from '../../hooks/useInstagram'
import { formatInr } from '../../lib/social/format-compact-metric'
import { MAX_LINKED_PRODUCTS } from '@/features/sites/api/instagram.schemas'
import type { LinkedProduct } from '../../lib/social/types'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

const toLinked = (p: CollectionProduct, siteId: string): LinkedProduct => ({
  id: p._id,
  name: p.name,
  price: p.price,
  imageUrl: getSiteAssetUrl(siteId, p.images?.[0]),
})

type LinkProductsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  mediaCaption?: string
  mediaThumbnail?: string
  productIds: string[]
  onSave: (productIds: string[]) => void | Promise<void>
  saving?: boolean
}

export const LinkProductsDialog = ({
  open,
  onOpenChange,
  siteId,
  mediaCaption,
  mediaThumbnail,
  productIds,
  onSave,
  saving = false,
}: LinkProductsDialogProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [extraSelected, setExtraSelected] = useState<LinkedProduct[]>([])

  const catalogQuery = useInstagramCatalogProducts(siteId, query, open)
  const linkedQuery = useLinkedProductsByIds(siteId, productIds, open && productIds.length > 0)

  useEffect(() => {
    if (!open) return
    setSelectedIds(productIds)
    setQuery('')
    setExtraSelected([])
    // Reset selection only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- omit productIds
  }, [open])

  useEffect(() => {
    if (!open || !linkedQuery.data?.length) return
    setExtraSelected(linkedQuery.data)
  }, [open, linkedQuery.data])

  // Preserve catalog order (newest first). Append linked/selected items missing from this page only.
  const fromApi = (catalogQuery.data?.products ?? []).map((p) => toLinked(p, siteId))
  const fromApiIds = new Set(fromApi.map((p) => p.id))
  const orphanSelected = extraSelected.filter((p) => !fromApiIds.has(p.id))
  const catalogProducts = [...fromApi, ...orphanSelected]

  const q = query.trim().toLowerCase()
  const filtered = q
    ? catalogProducts.filter((p) => p.name.toLowerCase().includes(q))
    : catalogProducts

  const toggle = (product: LinkedProduct) => {
    setSelectedIds((prev) => {
      if (prev.includes(product.id)) return prev.filter((x) => x !== product.id)
      if (prev.length >= MAX_LINKED_PRODUCTS) {
        toast.error(`You can link up to ${MAX_LINKED_PRODUCTS} products`)
        return prev
      }
      setExtraSelected((extras) =>
        extras.some((p) => p.id === product.id) ? extras : [...extras, product],
      )
      return [...prev, product.id]
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="space-y-3 border-b border-border px-5 py-4 text-left">
          <DialogTitle>Link products</DialogTitle>
          <DialogDescription>
            Choose up to {MAX_LINKED_PRODUCTS} products to track on this post.
          </DialogDescription>
          {(mediaThumbnail || mediaCaption) && (
            <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-2">
              {mediaThumbnail && (
                <img
                  src={mediaThumbnail}
                  alt=""
                  className="size-12 shrink-0 rounded-md object-cover"
                />
              )}
              {mediaCaption && (
                <p className="line-clamp-2 text-xs text-muted-foreground">{mediaCaption}</p>
              )}
            </div>
          )}
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products…"
              className="pl-9"
            />
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {(catalogQuery.isLoading || linkedQuery.isLoading) && filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              Loading products…
            </p>
          ) : filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              No products match your search.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((product) => {
                const selected = selectedIds.includes(product.id)
                return (
                  <li key={product.id}>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => toggle(product)}
                      className={cn(
                        'h-auto w-full justify-start gap-3 rounded-lg px-3 py-2.5 text-left shadow-none',
                        selected ? 'bg-action/10 hover:bg-action/10' : 'hover:bg-muted/60',
                      )}
                    >
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt=""
                          className="size-11 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <div className="size-11 shrink-0 rounded-md bg-muted" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {product.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatInr(product.price, currencySymbol)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                          selected
                            ? 'border-action bg-action text-white'
                            : 'border-border bg-background',
                        )}
                      >
                        {selected && <CheckIcon className="size-3" />}
                      </span>
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <DialogFooter className="flex-col gap-3 border-t border-border px-5 py-4 sm:flex-col [&>button]:flex-none">
          <p className="w-full text-xs text-muted-foreground">
            {selectedIds.length}/{MAX_LINKED_PRODUCTS} selected
          </p>
          <div className="flex w-full flex-row gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="flex-1 sm:flex-none"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="action"
              className="flex-1 sm:flex-none"
              loading={saving}
              disabled={saving}
              onClick={() => {
                void (async () => {
                  try {
                    await onSave(selectedIds)
                    onOpenChange(false)
                  } catch {
                    // Stay open; caller toasts.
                  }
                })()
              }}
            >
              {saving ? 'Saving…' : 'Link products'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

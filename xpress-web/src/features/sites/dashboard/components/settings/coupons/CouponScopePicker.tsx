import { useEffect, useMemo, useState } from 'react'
import { FolderIcon, PackageIcon, SearchIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { CouponPickerItem } from '@/features/sites/lib/discount-coupons'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'

type CouponScopePickerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  siteId: string
  items: CouponPickerItem[]
  selectedIds: string[]
  onDone: (selectedIds: string[]) => void
  loading?: boolean
  /** Placeholder icon when an item has no image. */
  itemKind?: 'category' | 'product'
  /** When set, blocks selecting more than this many items. */
  maxSelection?: number
}

const PickerThumb = ({
  siteId,
  imageId,
  title,
  itemKind,
}: {
  siteId: string
  imageId?: string | null
  title: string
  itemKind: 'category' | 'product'
}) => {
  const src = getSiteAssetUrl(siteId, imageId)
  const PlaceholderIcon = itemKind === 'category' ? FolderIcon : PackageIcon

  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="size-12 shrink-0 rounded-lg object-cover bg-muted"
      />
    )
  }

  return (
    <span
      className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
      aria-hidden="true"
      title={title}
    >
      <PlaceholderIcon className="size-5" />
    </span>
  )
}

export const CouponScopePicker = ({
  open,
  onOpenChange,
  title,
  siteId,
  items,
  selectedIds,
  onDone,
  loading = false,
  itemKind = 'product',
  maxSelection,
}: CouponScopePickerProps) => {
  const [draftIds, setDraftIds] = useState<string[]>(selectedIds)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (open) {
      setDraftIds(selectedIds)
      setQuery('')
    }
  }, [open, selectedIds])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((item) => item.title.toLowerCase().includes(q))
  }, [items, query])

  const atLimit =
    typeof maxSelection === 'number' && draftIds.length >= maxSelection

  const toggle = (id: string, checked: boolean) => {
    setDraftIds((prev) => {
      if (checked) {
        if (prev.includes(id)) return prev
        if (typeof maxSelection === 'number' && prev.length >= maxSelection) {
          toast.error(`You can select up to ${maxSelection} products.`)
          return prev
        }
        return [...prev, id]
      }
      return prev.filter((x) => x !== id)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[520px] max-h-[80vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-4">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="shrink-0 px-4 py-3">
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="pl-9"
              aria-label={`Search ${title.toLowerCase()}`}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-[100px]">
          {loading ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">No results</p>
          ) : (
            <ul className="space-y-0.5" role="listbox" aria-label={title} aria-multiselectable="true">
              {filtered.map((item) => {
                const checked = draftIds.includes(item._id)
                const checkboxId = `coupon-scope-${item._id}`
                const disabled = atLimit && !checked
                return (
                  <li key={item._id} role="option" aria-selected={checked}>
                    <Label
                      htmlFor={checkboxId}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-normal transition-colors hover:bg-muted/60',
                        checked && 'bg-action/5',
                        disabled && 'cursor-not-allowed opacity-50 hover:bg-transparent',
                      )}
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={(next) => toggle(item._id, next === true)}
                      />
                      <PickerThumb
                        siteId={siteId}
                        imageId={item.imageId}
                        title={item.title}
                        itemKind={itemKind}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        {item.title}
                      </span>
                    </Label>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-4 py-3 sm:justify-between">
          <p className="self-center text-xs text-muted-foreground">
            {typeof maxSelection === 'number'
              ? `${draftIds.length}/${maxSelection} selected`
              : `${draftIds.length} selected`}
          </p>
          <Button
            type="button"
            variant="action"
            onClick={() => {
              onDone(draftIds)
              onOpenChange(false)
            }}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type SelectedChipListProps = {
  siteId: string
  items: CouponPickerItem[]
  onRemove: (id: string) => void
  itemKind?: 'category' | 'product'
}

/** ~6 compact rows visible; extra items scroll. */
const SELECTED_LIST_MAX_H =
  'max-h-[calc(6*2.5rem+5*0.375rem)]' /* 6×40px rows + 5×6px gaps */

export const CouponSelectedChips = ({
  siteId,
  items,
  onRemove,
  itemKind = 'product',
}: SelectedChipListProps) => {
  if (items.length === 0) return null
  return (
    <ul
      className={cn(
        'space-y-1.5 overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        SELECTED_LIST_MAX_H,
      )}
    >
      {items.map((item) => {
        const src = getSiteAssetUrl(siteId, item.imageId)
        const PlaceholderIcon = itemKind === 'category' ? FolderIcon : PackageIcon
        return (
          <li
            key={item._id}
            className="flex h-10 overflow-hidden rounded-lg border border-border bg-background"
          >
            {src ? (
              <img
                src={src}
                alt=""
                className="size-10 shrink-0 object-cover bg-muted"
              />
            ) : (
              <span
                className="flex size-10 shrink-0 items-center justify-center bg-muted text-muted-foreground"
                aria-hidden="true"
              >
                <PlaceholderIcon className="size-4" />
              </span>
            )}
            <div className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5">
              <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                {item.title}
              </p>
              <button
                type="button"
                onClick={() => onRemove(item._id)}
                className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label={`Remove ${item.title}`}
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

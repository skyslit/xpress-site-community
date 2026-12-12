import { useEffect, useState } from 'react'
import { ChevronRightIcon, Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CatalogProductThumbnail } from '../../components/store/CatalogProductThumbnail'
import { useCategories } from '../../hooks/useCategories'
import { useCatalogProducts, useCollections } from '../../hooks/useCollections'
import {
  BUTTON_LINK_TYPE_LABELS,
  BUTTON_LINK_TYPE_OPTIONS,
  actionToLinkType,
  normalizeButtonAction,
} from '../lib/button-action'
import { PREBUILT_PAGES } from '../lib/prebuilt-pages'
import type { ButtonAction, ButtonLinkTargetType, ButtonLinkType } from '../lib/types'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

export type LinkPageOption = {
  id: string
  name: string
  slug?: string
  pageType?: string
}

export type ButtonLinkTargetItem = {
  id: string
  title: string
  subtitle?: string
  imageId?: string | null
  isPrebuilt?: boolean
}

export function buttonLinkTargetTitle(targetType: ButtonLinkTargetType) {
  if (targetType === 'product') return 'Select Product'
  if (targetType === 'category') return 'Select Category'
  if (targetType === 'collection') return 'Select Collection'
  return 'Select Page'
}

export function applyTargetSelection(
  linkType: ButtonLinkTargetType,
  item: ButtonLinkTargetItem,
): NonNullable<ButtonAction> {
  if (linkType === 'product') {
    return { type: 'product', productId: item.id, productName: item.title }
  }
  if (linkType === 'category') {
    return { type: 'category', categoryId: item.id, categoryTitle: item.title }
  }
  if (linkType === 'collection') {
    return { type: 'collection', collectionId: item.id, collectionTitle: item.title }
  }
  return { type: 'page', pageId: item.id, pageName: item.title }
}

export function ButtonLinkTargetSelector({
  siteId,
  pages,
  targetType,
  selectedId: initialSelectedId,
  onSelect,
  onClose,
  embedded = false,
}: {
  siteId: string
  pages: LinkPageOption[]
  targetType: ButtonLinkTargetType
  selectedId?: string
  onSelect: (item: ButtonLinkTargetItem) => void
  /** Required in dialog mode (Cancel). Unused when embedded. */
  onClose?: () => void
  /** When true, list + Select only — parent chrome owns back navigation. */
  embedded?: boolean
}) {
  const { currencySymbol } = useSiteDashboardContext()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedId, setSelectedId] = useState(initialSelectedId ?? '')

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const { data: categoriesData, isPending: categoriesPending } = useCategories(
    siteId,
    { limit: 100, search: debouncedSearch || undefined },
    targetType === 'category',
  )
  const { data: productsData, isPending: productsPending } = useCatalogProducts(
    siteId,
    { limit: 100, search: debouncedSearch || undefined },
    targetType === 'product',
  )
  const { data: collectionsData, isPending: collectionsPending } = useCollections(
    siteId,
    { limit: 100, search: debouncedSearch || undefined },
    targetType === 'collection',
  )

  const items: ButtonLinkTargetItem[] =
    targetType === 'product'
      ? (productsData?.products.map((p) => ({
          id: p._id,
          title: p.name || 'Untitled product',
          subtitle: p.price != null ? `${currencySymbol}${Number(p.price).toFixed(2)}` : undefined,
          imageId: p.images?.[0] ?? null,
        })) ?? [])
      : targetType === 'category'
        ? (categoriesData?.categories.map((c) => ({
            id: c._id,
            title: c.title || 'Untitled category',
            subtitle: c.subtitle || `${c.productCount ?? 0} products`,
            imageId: c.bannerImage ?? null,
          })) ?? [])
        : targetType === 'collection'
          ? (collectionsData?.collections.map((c) => ({
              id: c._id,
              title: c.title || 'Untitled collection',
              subtitle: c.subtitle || `${c.productCount ?? 0} products`,
              imageId: c.bannerImage ?? null,
            })) ?? [])
          : (() => {
              const keyword = debouncedSearch.trim().toLowerCase()
              const apiSlugs = new Set(
                pages.map((p) => (p.slug ? p.slug.toLowerCase() : '')).filter(Boolean),
              )
              const prebuilt = PREBUILT_PAGES.filter(
                (p) => !apiSlugs.has(p.slug.toLowerCase()),
              ).map((p) => ({
                id: p.id,
                title: p.title,
                subtitle: p.url,
                imageId: null as string | null,
                isPrebuilt: true,
              }))
              const custom = pages.map((p) => ({
                id: p.id,
                title: p.name,
                subtitle: p.slug ? `/${p.slug}` : p.pageType,
                imageId: null as string | null,
              }))
              return [...custom, ...prebuilt].filter((item) => {
                if (!keyword) return true
                return `${item.title} ${item.subtitle ?? ''}`.toLowerCase().includes(keyword)
              })
            })()

  const loading =
    (targetType === 'product' && productsPending) ||
    (targetType === 'category' && categoriesPending) ||
    (targetType === 'collection' && collectionsPending)

  const searchPlaceholder =
    targetType === 'product'
      ? 'Search Products'
      : targetType === 'category'
        ? 'Search Categories'
        : targetType === 'collection'
          ? 'Search Collections'
          : 'Search Pages'

  const handleSelect = () => {
    const selected = items.find((item) => item.id === selectedId)
    if (!selected) {
      toast.error('Select an item')
      return
    }
    onSelect(selected)
  }

  const body = (
    <div className="space-y-3">
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={searchPlaceholder}
      />
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" />
          Loading…
        </div>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No matches found</p>
      ) : (
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {items.map((item) => {
            const selected = item.id === selectedId
            return (
              <button
                key={item.id}
                type="button"
                className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                  selected ? 'border-primary bg-secondary' : 'border-border hover:bg-muted/40'
                }`}
                onClick={() => setSelectedId(item.id)}
              >
                <CatalogProductThumbnail siteId={siteId} imageId={item.imageId} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  {item.subtitle || item.isPrebuilt ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.subtitle}
                      {item.isPrebuilt
                        ? item.subtitle
                          ? ' · Built-in page'
                          : 'Built-in page'
                        : ''}
                    </span>
                  ) : null}
                </span>
                <span
                  className={`flex size-5 shrink-0 items-center justify-center rounded border ${
                    selected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border'
                  }`}
                >
                  {selected ? '✓' : null}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )

  if (embedded) {
    return (
      <div className="space-y-4">
        {body}
        <div className="flex justify-end">
          <Button type="button" onClick={handleSelect}>
            Select
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <DialogHeader className="px-6 pt-6">
        <DialogTitle>{buttonLinkTargetTitle(targetType)}</DialogTitle>
      </DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">{body}</div>
      <DialogFooter className="px-6 pb-6">
        {onClose ? (
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        ) : null}
        <Button type="button" onClick={handleSelect}>
          Select
        </Button>
      </DialogFooter>
    </>
  )
}

export function LinkActionFields({
  value,
  onChange,
  defaultOpenInNewTab = true,
  noLinkHint = 'This button will not be displayed as a link.',
  allowedTypes = BUTTON_LINK_TYPE_OPTIONS,
  openInNewTabFor = 'external',
  onRequestTargetPick,
}: {
  value: NonNullable<ButtonAction>
  onChange: (next: NonNullable<ButtonAction>) => void
  defaultOpenInNewTab?: boolean
  noLinkHint?: string
  allowedTypes?: ButtonLinkType[]
  openInNewTabFor?: 'external' | 'all'
  onRequestTargetPick: (type: ButtonLinkTargetType) => void
}) {
  const linkType = actionToLinkType(value)
  const resolvedType = allowedTypes.includes(linkType)
    ? linkType
    : (allowedTypes[0] ?? 'no-link')
  const url = value.linkUrl ?? ''
  const openInNewTab = value.openInNewTab ?? defaultOpenInNewTab
  const productId = value.productId ?? ''
  const productName = value.productName ?? ''
  const categoryId = value.categoryId ?? ''
  const categoryTitle = value.categoryTitle ?? ''
  const pageId = value.pageId ?? ''
  const pageName = value.pageName ?? ''
  const collectionId = value.collectionId ?? ''
  const collectionTitle = value.collectionTitle ?? ''
  const showOpenInNewTab =
    resolvedType === 'external' ||
    (openInNewTabFor === 'all' && resolvedType !== 'no-link')

  const selectedTargetLabel =
    resolvedType === 'product'
      ? productName
      : resolvedType === 'category'
        ? categoryTitle
        : resolvedType === 'page'
          ? pageName
          : resolvedType === 'collection'
            ? collectionTitle
            : ''

  const withOptionalOpenInNewTab = (
    next: NonNullable<ButtonAction>,
  ): NonNullable<ButtonAction> => {
    if (next.type === 'no-link' || openInNewTabFor !== 'all') return next
    return { ...next, openInNewTab }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Link to</Label>
        <Select
          value={resolvedType}
          onValueChange={(v) => {
            const next = v as ButtonLinkType
            if (next === 'no-link') {
              onChange({ type: 'no-link' })
              return
            }
            if (next === 'external') {
              onChange({ type: 'external', linkUrl: url, openInNewTab })
              return
            }
            if (next === 'product') {
              onChange(
                withOptionalOpenInNewTab({
                  type: 'product',
                  productId,
                  productName,
                }),
              )
              return
            }
            if (next === 'category') {
              onChange(
                withOptionalOpenInNewTab({
                  type: 'category',
                  categoryId,
                  categoryTitle,
                }),
              )
              return
            }
            if (next === 'collection') {
              onChange(
                withOptionalOpenInNewTab({
                  type: 'collection',
                  collectionId,
                  collectionTitle,
                }),
              )
              return
            }
            onChange(
              withOptionalOpenInNewTab({
                type: 'page',
                pageId,
                pageName,
              }),
            )
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {allowedTypes.map((type) => (
              <SelectItem key={type} value={type}>
                {BUTTON_LINK_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {resolvedType === 'no-link' ? (
        <p className="text-sm text-muted-foreground">{noLinkHint}</p>
      ) : null}
      {resolvedType === 'external' ? (
        <div className="space-y-2">
          <Label>URL</Label>
          <Input
            value={url}
            onChange={(e) =>
              onChange({
                type: 'external',
                linkUrl: e.target.value,
                openInNewTab,
              })
            }
            placeholder="https://"
          />
        </div>
      ) : null}
      {resolvedType === 'product' ||
      resolvedType === 'category' ||
      resolvedType === 'page' ||
      resolvedType === 'collection' ? (
        <Button
          type="button"
          variant="outline"
          className="h-auto w-full justify-between px-3 py-2.5 text-left font-normal whitespace-normal"
          onClick={() => onRequestTargetPick(resolvedType)}
        >
          <span className={selectedTargetLabel ? '' : 'text-muted-foreground'}>
            {selectedTargetLabel || buttonLinkTargetTitle(resolvedType)}
          </span>
          <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
        </Button>
      ) : null}
      {showOpenInNewTab ? (
        <Label className="flex items-center gap-2 text-sm font-normal">
          <Checkbox
            checked={openInNewTab}
            onCheckedChange={(v) => {
              const checked = Boolean(v)
              if (resolvedType === 'external') {
                onChange({ type: 'external', linkUrl: url, openInNewTab: checked })
                return
              }
              if (resolvedType === 'product') {
                onChange({
                  type: 'product',
                  productId,
                  productName,
                  openInNewTab: checked,
                })
                return
              }
              if (resolvedType === 'category') {
                onChange({
                  type: 'category',
                  categoryId,
                  categoryTitle,
                  openInNewTab: checked,
                })
                return
              }
              if (resolvedType === 'collection') {
                onChange({
                  type: 'collection',
                  collectionId,
                  collectionTitle,
                  openInNewTab: checked,
                })
                return
              }
              onChange({
                type: 'page',
                pageId,
                pageName,
                openInNewTab: checked,
              })
            }}
          />
          Open in new tab
        </Label>
      ) : null}
    </div>
  )
}

/** Link editor with in-place target picker (announcements, navbar, site-editor button edit). */
export function LinkActionEditor({
  siteId,
  pages,
  value,
  onChange,
  defaultOpenInNewTab = true,
  noLinkHint = 'No link — message text only.',
  allowedTypes = BUTTON_LINK_TYPE_OPTIONS,
  openInNewTabFor = 'external',
  picking,
  onPickingChange,
}: {
  siteId: string
  pages: LinkPageOption[]
  value: ButtonAction
  onChange: (next: NonNullable<ButtonAction>) => void
  defaultOpenInNewTab?: boolean
  noLinkHint?: string
  allowedTypes?: ButtonLinkType[]
  openInNewTabFor?: 'external' | 'all'
  /** Parent-owned flag; when cleared externally (e.g. Esc), picker closes. */
  picking: boolean
  onPickingChange: (picking: boolean) => void
}) {
  const action = normalizeButtonAction(value)
  const [targetPicker, setTargetPicker] = useState<ButtonLinkTargetType | null>(null)

  useEffect(() => {
    if (!picking) setTargetPicker(null)
  }, [picking])

  const setPicker = (next: ButtonLinkTargetType | null) => {
    setTargetPicker(next)
    onPickingChange(next !== null)
  }

  if (targetPicker) {
    return (
      <ButtonLinkTargetSelector
        siteId={siteId}
        pages={pages}
        targetType={targetPicker}
        selectedId={
          targetPicker === 'product'
            ? action.productId
            : targetPicker === 'category'
              ? action.categoryId
              : targetPicker === 'collection'
                ? action.collectionId
                : action.pageId
        }
        onSelect={(item) => {
          const selected = applyTargetSelection(targetPicker, item)
          onChange(
            openInNewTabFor === 'all'
              ? {
                  ...selected,
                  openInNewTab: action.openInNewTab ?? defaultOpenInNewTab,
                }
              : selected,
          )
          setPicker(null)
        }}
        onClose={() => setPicker(null)}
      />
    )
  }

  return (
    <LinkActionFields
      value={action}
      onChange={onChange}
      defaultOpenInNewTab={defaultOpenInNewTab}
      noLinkHint={noLinkHint}
      allowedTypes={allowedTypes}
      openInNewTabFor={openInNewTabFor}
      onRequestTargetPick={setPicker}
    />
  )
}

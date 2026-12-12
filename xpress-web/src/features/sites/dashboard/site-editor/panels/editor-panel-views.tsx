import { useState, type ReactNode } from 'react'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ImageIcon,
  MoreVerticalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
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
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { siteVideoThumbnailUrl } from '@/features/sites/lib/site-video-cdn'
import { ColorPicker } from '@/features/sites/dashboard/components/design/ColorPicker'
import { DEFAULT_WHEEL_COLOR, normalizeHex } from '@/features/sites/dashboard/lib/color'
import { CatalogProductThumbnail } from '../../components/store/CatalogProductThumbnail'
import { useCategories } from '../../hooks/useCategories'
import { useCatalogProducts } from '../../hooks/useCollections'
import { EditableText, BlockMediaPicker } from '../components/editor-hit-targets'
import { RatingStepper } from '../components/block-card-controls'
import { EditorOverlayChrome } from '../components/EditorOverlayChrome'
import { LinkActionFields } from '../components/LinkActionEditor'
import { createId, useSiteEditor } from '../context/SiteEditorContext'
import { resolveVideoId } from '../lib/block-media'
import {
  applyImageChange,
  deviceCropType,
  resolveImageId,
  resolveOriginalImageId,
} from '../lib/image-device'
import { BUTTON_LINK_TYPE_OPTIONS } from '../lib/button-action'
import {
  type ButtonBorderOption,
  type ButtonShapeOption,
} from '../lib/button-style-template'
import { getRegisteredBlockMeta } from '../lib/block-registry'
import {
  SLIDE_ALIGNMENT_OPTIONS,
  type SlideAlignmentOption,
} from '../lib/slide-settings'
import {
  expiryAtFromDatetimeLocal,
  toDatetimeLocalValue,
} from '../lib/countdown-expiry-utils'
import type {
  ButtonAction,
  ButtonLinkTargetType,
  EditorPage,
} from '../lib/types'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

function asString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function FontColorPicker({
  value,
  onChange,
  label = 'Font colour',
}: {
  value: string
  onChange: (value: string) => void
  label?: string
}) {
  const isDefault = value === 'default' || !value
  const hex = normalizeHex(value) ?? DEFAULT_WHEEL_COLOR

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Label>{label}</Label>
        <Button
          type="button"
          size="sm"
          variant={isDefault ? 'default' : 'outline'}
          onClick={() => onChange('default')}
        >
          Default
        </Button>
      </div>
      <ColorPicker
        value={isDefault ? DEFAULT_WHEEL_COLOR : hex}
        title={label}
        aria-label={'Choose ' + label.toLowerCase()}
        onChange={(next) => onChange(next.hex)}
      />
    </div>
  )
}

function moveItem<T>(list: T[], from: number, direction: 'up' | 'down'): T[] {
  const to = direction === 'up' ? from - 1 : from + 1
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

export type ButtonDraft = {
  key: string
  buttonText: string
  buttonAction: NonNullable<ButtonAction>
  shape: ButtonShapeOption
  fontColor: string
  border: ButtonBorderOption
  borderColor: string
  blockId: string
  fieldPrefix?: string
  itemIndex?: number
  contextLabel?: string
}

export function TextEditPanel({
  label,
  contextLabel,
  initialValue,
  initialStyle,
  onSave,
  onClose,
  onBack,
}: {
  label: string
  contextLabel?: string
  initialValue: string
  initialStyle?: { fontColor?: string; dropShadow?: string }
  onSave: (
    value: string,
    style: { fontColor?: string; dropShadow?: string },
  ) => void
  onClose: () => void
  onBack?: () => void
}) {
  const [text, setText] = useState(initialValue)
  const [fontColor, setFontColor] = useState(initialStyle?.fontColor ?? 'default')
  const [dropShadow, setDropShadow] = useState(initialStyle?.dropShadow ?? 'default')

  return (
    <EditorOverlayChrome
      title={`Edit ${label}`}
      contextLabel={contextLabel}
      onClose={onClose}
      onBack={onBack}
      onSave={() =>
        onSave(text, {
          fontColor: fontColor === 'default' ? undefined : fontColor,
          dropShadow: dropShadow === 'default' ? undefined : dropShadow,
        })
      }
    >
      <div className="space-y-4">
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} autoFocus />
        <FontColorPicker value={fontColor} onChange={setFontColor} />
        <div className="space-y-2">
          <Label>Drop shadow</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={dropShadow}
            onValueChange={(v) => {
              if (v) setDropShadow(v)
            }}
            className="flex w-full"
          >
            <ToggleGroupItem value="default" className="flex-1">
              Default
            </ToggleGroupItem>
            <ToggleGroupItem value="on" className="flex-1">
              On
            </ToggleGroupItem>
            <ToggleGroupItem value="off" className="flex-1">
              Off
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
    </EditorOverlayChrome>
  )
}

export function ButtonEditPanel({
  draft,
  onChange,
  onRequestTargetPick,
  onSave,
  onClose,
  onBack,
}: {
  draft: ButtonDraft
  onChange: (next: ButtonDraft) => void
  onRequestTargetPick: (type: ButtonLinkTargetType) => void
  onSave: () => void
  onClose: () => void
  onBack?: () => void
}) {
  return (
    <EditorOverlayChrome
      title="Button"
      contextLabel={draft.contextLabel}
      onClose={onClose}
      onBack={onBack}
      onSave={onSave}
    >
      <Tabs defaultValue="link" className="gap-4">
        <TabsList variant="default" className="w-full">
          <TabsTrigger value="link" className="flex-1">
            Link
          </TabsTrigger>
          <TabsTrigger value="style" className="flex-1">
            Style
          </TabsTrigger>
        </TabsList>
        <TabsContent value="link" className="mt-0">
          <LinkActionFields
            value={draft.buttonAction}
            onChange={(buttonAction) => onChange({ ...draft, buttonAction })}
            allowedTypes={BUTTON_LINK_TYPE_OPTIONS}
            noLinkHint="This button will not be displayed as a link."
            onRequestTargetPick={onRequestTargetPick}
          />
        </TabsContent>
        <TabsContent value="style" className="mt-0 space-y-4">
          <div className="space-y-2">
            <Label>Button label</Label>
            <Input
              value={draft.buttonText}
              onChange={(e) => onChange({ ...draft, buttonText: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Button type</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={draft.shape}
              onValueChange={(v) => {
                if (v) onChange({ ...draft, shape: v as ButtonShapeOption })
              }}
              className="flex w-full flex-wrap"
            >
              {(
                [
                  ['default', 'Default'],
                  ['rectangle', 'Rectangle'],
                  ['rounded', 'Rounded'],
                  ['pill', 'Pill'],
                ] as const
              ).map(([value, label]) => (
                <ToggleGroupItem key={value} value={value} className="flex-1">
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <FontColorPicker
            label="Font colour"
            value={draft.fontColor}
            onChange={(fontColor) => onChange({ ...draft, fontColor })}
          />
          <div className="space-y-2">
            <Label>Border</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={draft.border}
              onValueChange={(v) => {
                if (v) onChange({ ...draft, border: v as ButtonBorderOption })
              }}
              className="flex w-full"
            >
              <ToggleGroupItem value="default" className="flex-1">
                Default
              </ToggleGroupItem>
              <ToggleGroupItem value="on" className="flex-1">
                On
              </ToggleGroupItem>
              <ToggleGroupItem value="off" className="flex-1">
                Off
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          {draft.border === 'on' ? (
            <FontColorPicker
              label="Border colour"
              value={draft.borderColor}
              onChange={(borderColor) => onChange({ ...draft, borderColor })}
            />
          ) : null}
        </TabsContent>
      </Tabs>
    </EditorOverlayChrome>
  )
}

export function BlockSettingsPanel({
  contextLabel,
  marginTop,
  marginBottom,
  onSave,
  onClose,
}: {
  contextLabel?: string
  marginTop: number
  marginBottom: number
  onSave: (next: { marginTop: number; marginBottom: number }) => void
  onClose: () => void
}) {
  const [top, setTop] = useState(marginTop)
  const [bottom, setBottom] = useState(marginBottom)

  return (
    <EditorOverlayChrome
      title="Block Settings"
      contextLabel={contextLabel}
      onClose={onClose}
      onSave={() => onSave({ marginTop: top, marginBottom: bottom })}
    >
      <div className="space-y-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Margin top</Label>
            <span className="text-sm tabular-nums text-muted-foreground">{top}px</span>
          </div>
          <Slider
            min={-300}
            max={300}
            step={1}
            value={[top]}
            onValueChange={(v) => setTop(v[0] ?? 0)}
          />
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Margin bottom</Label>
            <span className="text-sm tabular-nums text-muted-foreground">{bottom}px</span>
          </div>
          <Slider
            min={-300}
            max={300}
            step={1}
            value={[bottom]}
            onValueChange={(v) => setBottom(v[0] ?? 0)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setTop(0)
            setBottom(0)
          }}
        >
          Reset to Default
        </Button>
      </div>
    </EditorOverlayChrome>
  )
}

export function ReorderBlocksPanel({
  onClose,
  onMove,
}: {
  onClose: () => void
  onMove: (from: number, to: number) => void
}) {
  const { blocks } = useSiteEditor()

  return (
    <EditorOverlayChrome
      title="Reorder blocks"
      description="Move sections up or down."
      onClose={onClose}
      closeLabel="Done"
    >
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
        {blocks.map((block, index) => {
          const meta = getRegisteredBlockMeta(block.type)
          const Icon = meta?.icon
          return (
            <div
              key={block.id}
              className="flex items-center gap-2 px-3 py-2.5 hover:bg-muted/30"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                {Icon ? <Icon className="size-4 text-muted-foreground" /> : null}
              </div>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {meta?.title ?? block.type}
              </span>
              <div className="flex items-center gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label="Move up"
                  onClick={() => onMove(index, index - 1)}
                >
                  <ChevronUpIcon className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index >= blocks.length - 1}
                  aria-label="Move down"
                  onClick={() => onMove(index, index + 1)}
                >
                  <ChevronDownIcon className="size-4" />
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </EditorOverlayChrome>
  )
}

export function PageSettingsPanel({
  page,
  onSave,
  onEditMetaTitle,
  onEditMetaDescription,
  onClose,
}: {
  page: EditorPage
  onSave: (patch: Partial<EditorPage>) => void
  onEditMetaTitle: (draft: Partial<EditorPage>) => void | Promise<void>
  onEditMetaDescription: (draft: Partial<EditorPage>) => void | Promise<void>
  onClose: () => void
}) {
  const { siteId } = useSiteEditor()
  const [name, setName] = useState(page.name)
  const [slug, setSlug] = useState(page.slug ?? '')
  const [mappedCategoryId, setMappedCategoryId] = useState(page.mappedCategoryId ?? '')
  const [mappedProductId, setMappedProductId] = useState(page.mappedProductId ?? '')
  const [linkUrl, setLinkUrl] = useState(page.linkUrl ?? '')

  const isHome =
    page.pageType === 'home' || (page.slug ?? '').trim().toLowerCase() === 'home'
  const showSlug =
    !isHome &&
    page.pageType !== 'product' &&
    page.pageType !== 'category' &&
    page.pageType !== 'link'

  const { data: categoriesData, isPending: categoriesPending } = useCategories(
    siteId,
    { limit: 100 },
    page.pageType === 'category',
  )
  const { data: productsData, isPending: productsPending } = useCatalogProducts(
    siteId,
    { limit: 100 },
    page.pageType === 'product',
  )

  const buildDraft = (): Partial<EditorPage> => {
    const draft: Partial<EditorPage> = { name: name.trim() || page.name }
    if (showSlug) draft.slug = slug.trim()
    if (page.pageType === 'category') draft.mappedCategoryId = mappedCategoryId || undefined
    if (page.pageType === 'product') draft.mappedProductId = mappedProductId || undefined
    if (page.pageType === 'link') draft.linkUrl = linkUrl.trim() || undefined
    return draft
  }

  return (
    <EditorOverlayChrome
      title="Page settings"
      contextLabel={page.name}
      onClose={onClose}
      onSave={() => onSave(buildDraft())}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {showSlug ? (
          <div className="space-y-2">
            <Label>Slug</Label>
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
            />
          </div>
        ) : null}
        {page.pageType === 'category' ? (
          <div className="space-y-2">
            <Label>Mapped category</Label>
            {categoriesPending ? (
              <p className="text-sm text-muted-foreground">Loading categories…</p>
            ) : (
              <Select
                value={mappedCategoryId || undefined}
                onValueChange={setMappedCategoryId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {(categoriesData?.categories ?? []).map((category) => (
                    <SelectItem key={category._id} value={category._id}>
                      {category.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        ) : null}
        {page.pageType === 'product' ? (
          <div className="space-y-2">
            <Label>Mapped product</Label>
            {productsPending ? (
              <p className="text-sm text-muted-foreground">Loading products…</p>
            ) : (
              <Select
                value={mappedProductId || undefined}
                onValueChange={setMappedProductId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select product" />
                </SelectTrigger>
                <SelectContent>
                  {(productsData?.products ?? []).map((product) => (
                    <SelectItem key={product._id} value={product._id}>
                      {product.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        ) : null}
        {page.pageType === 'link' ? (
          <div className="space-y-2">
            <Label>External URL</Label>
            <Input
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://"
            />
          </div>
        ) : null}
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2.5 text-left hover:bg-muted/30"
          onClick={() => void onEditMetaTitle(buildDraft())}
        >
          <span>
            <span className="block text-sm font-medium">Meta title</span>
            <span className="block text-xs text-muted-foreground">
              {page.metaTitle || 'Add a meta title'}
            </span>
          </span>
          <PencilIcon className="size-4 text-muted-foreground" />
        </button>
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2.5 text-left hover:bg-muted/30"
          onClick={() => void onEditMetaDescription(buildDraft())}
        >
          <span>
            <span className="block text-sm font-medium">Meta description</span>
            <span className="block text-xs text-muted-foreground">
              {page.metaDescription || 'Add a meta description'}
            </span>
          </span>
          <PencilIcon className="size-4 text-muted-foreground" />
        </button>
      </div>
    </EditorOverlayChrome>
  )
}

export function SimpleFieldPanel({
  title,
  contextLabel,
  description,
  initialValue,
  multiline,
  onSave,
  onClose,
  onBack,
}: {
  title: string
  contextLabel?: string
  description?: string
  initialValue: string
  multiline?: boolean
  onSave: (value: string) => void
  onClose: () => void
  onBack?: () => void
}) {
  const [value, setValue] = useState(initialValue)
  return (
    <EditorOverlayChrome
      title={title}
      contextLabel={contextLabel}
      description={description}
      onClose={onClose}
      onBack={onBack}
      onSave={() => onSave(value)}
      saveLabel="Done"
    >
      {multiline ? (
        <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={4} />
      ) : (
        <Input value={value} onChange={(e) => setValue(e.target.value)} />
      )}
    </EditorOverlayChrome>
  )
}

export function ManageSlidesPanel({
  siteId,
  title,
  contextLabel,
  itemSingular,
  listKey,
  items,
  onChange,
  onSave,
  onAlign,
  onClose,
}: {
  siteId: string
  title: string
  contextLabel?: string
  itemSingular: string
  listKey: 'slides' | 'items'
  items: Record<string, unknown>[]
  onChange: (items: Record<string, unknown>[]) => void
  onSave: () => void
  onAlign: (index: number) => void
  onClose: () => void
}) {
  const { imageDeviceMode } = useSiteEditor()
  return (
    <EditorOverlayChrome
      title={title}
      contextLabel={contextLabel}
      onClose={onClose}
      onSave={() => {
        if (items.length < 1) {
          toast.error(`Keep at least one ${itemSingular.toLowerCase()}`)
          return
        }
        onSave()
      }}
    >
      <div className="space-y-3">
        {items.length === 0 ? (
          <p className="rounded-xl border border-border px-4 py-8 text-center text-sm text-muted-foreground">
            No {itemSingular.toLowerCase()}s yet. Tap New {itemSingular} below.
          </p>
        ) : (
          items.map((item, index) => {
            const imageId = resolveImageId(item, imageDeviceMode)
            const videoId = resolveVideoId(item)
            const src = videoId
              ? siteVideoThumbnailUrl(siteId, videoId)
              : getSiteAssetUrl(siteId, imageId)
            const headline =
              String(item.headline ?? '').trim() || `${itemSingular} ${index + 1}`
            return (
              <div key={String(item.id ?? index)} className="flex gap-3">
                <span className="mt-2 w-5 shrink-0 text-sm tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-border">
                  <div className="relative aspect-video bg-muted/60">
                    {src ? (
                      <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
                    ) : (
                      <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground">
                        <ImageIcon className="size-8" />
                        <span className="text-xs">No media</span>
                      </div>
                    )}
                    <div className="absolute top-2 right-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon-sm"
                            className="bg-background/90 shadow-sm"
                            aria-label={`${itemSingular} options`}
                          >
                            <MoreVerticalIcon className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onAlign(index)}>
                            Alignment
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            disabled={items.length <= 1}
                            onClick={() => onChange(items.filter((_, i) => i !== index))}
                          >
                            Delete {itemSingular}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <div className="absolute right-2 bottom-2 flex flex-col gap-0.5 rounded-md bg-background/90 p-0.5 shadow-sm">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={index === 0}
                        aria-label="Move up"
                        onClick={() => onChange(moveItem(items, index, 'up'))}
                      >
                        <ChevronUpIcon className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={index >= items.length - 1}
                        aria-label="Move down"
                        onClick={() => onChange(moveItem(items, index, 'down'))}
                      >
                        <ChevronDownIcon className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="border-t border-border bg-muted/20 px-3 py-2">
                    <p className="line-clamp-2 text-sm font-medium">{headline}</p>
                  </div>
                </div>
              </div>
            )
          })
        )}

        <Button
          type="button"
          variant="outline"
          className="w-full border-dashed"
          onClick={() => {
            const next =
              listKey === 'slides'
                ? {
                    id: createId('slide'),
                    headline: 'New slide',
                    description: 'Describe this slide',
                    imageId: null,
                    videoId: null,
                    buttonText: 'Shop Now',
                    buttonAction: null,
                  }
                : {
                    id: createId('collage'),
                    headline: 'New item',
                    subheading: 'Describe this item',
                    imageId: null,
                    videoId: null,
                    buttonText: 'Shop Now',
                    buttonAction: null,
                  }
            onChange([...items, next])
          }}
        >
          <PlusIcon className="size-4" />
          New {itemSingular}
        </Button>
      </div>
    </EditorOverlayChrome>
  )
}

export function SlideAlignmentPanel({
  contextLabel,
  initialAlignment,
  onSave,
  onClose,
  onBack,
  footer,
}: {
  contextLabel?: string
  initialAlignment: SlideAlignmentOption
  onSave: (alignment: SlideAlignmentOption) => void
  onClose: () => void
  onBack?: () => void
  footer?: ReactNode
}) {
  const [alignment, setAlignment] = useState(initialAlignment)

  return (
    <EditorOverlayChrome
      title="Slide Settings"
      contextLabel={contextLabel}
      onClose={onClose}
      onBack={onBack}
      onSave={() => onSave(alignment)}
    >
      <div className="space-y-2">
        <Label>Alignment</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={alignment}
          onValueChange={(v) => {
            if (v) setAlignment(v as SlideAlignmentOption)
          }}
          className="flex w-full flex-wrap"
        >
          {SLIDE_ALIGNMENT_OPTIONS.map((opt) => (
            <ToggleGroupItem key={opt.value} value={opt.value} className="flex-1 capitalize">
              {opt.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {footer}
    </EditorOverlayChrome>
  )
}

export function ManageTestimonialsPanel({
  contextLabel,
  items,
  onChange,
  onEditText,
  onClose,
}: {
  contextLabel?: string
  items: { id: string; quote: string; attribution: string; rating: number; [key: string]: unknown }[]
  onChange: (
    items: { id: string; quote: string; attribution: string; rating: number; [key: string]: unknown }[],
  ) => void
  onEditText: (index: number, field: string, label: string, value: string) => void
  onClose: () => void
}) {
  return (
    <EditorOverlayChrome
      title="Manage testimonials"
      contextLabel={contextLabel}
      onClose={onClose}
      closeLabel="Done"
    >
      <div className="space-y-3">
        {items.length === 0 ? (
          <p className="rounded-xl border border-border px-4 py-8 text-center text-sm text-muted-foreground">
            No testimonials yet. Add one below.
          </p>
        ) : null}
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {items.map((item, index) => (
            <div key={item.id} className="space-y-2 px-3 py-3 hover:bg-muted/30">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label="Move up"
                  onClick={() => onChange(moveItem(items, index, 'up'))}
                >
                  <ChevronUpIcon className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index >= items.length - 1}
                  aria-label="Move down"
                  onClick={() => onChange(moveItem(items, index, 'down'))}
                >
                  <ChevronDownIcon className="size-4" />
                </Button>
                <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                  #{index + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete testimonial"
                  onClick={() => onChange(items.filter((_, i) => i !== index))}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </div>
              <EditableText
                label="Quote"
                value={item.quote}
                onClick={() => onEditText(index, 'quote', 'Quote', item.quote)}
              />
              <EditableText
                label="Attribution"
                value={item.attribution}
                onClick={() => onEditText(index, 'attribution', 'Attribution', item.attribution)}
              />
              <RatingStepper
                value={item.rating}
                onChange={(rating) => {
                  const next = [...items]
                  next[index] = { ...item, rating }
                  onChange(next)
                }}
              />
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full border-dashed"
          onClick={() =>
            onChange([
              ...items,
              {
                id: createId('testimonial'),
                quote: 'Add a customer quote',
                attribution: 'Happy customer',
                rating: 5,
              },
            ])
          }
        >
          <PlusIcon className="size-4" />
          New testimonial
        </Button>
      </div>
    </EditorOverlayChrome>
  )
}

export function ManageLogosPanel({
  siteId,
  contextLabel,
  items,
  onChange,
  onEditText,
  onClose,
}: {
  siteId: string
  contextLabel?: string
  items: Record<string, unknown>[]
  onChange: (items: Record<string, unknown>[]) => void
  onEditText: (index: number, field: string, label: string, value: string) => void
  onClose: () => void
}) {
  const { imageDeviceMode } = useSiteEditor()
  return (
    <EditorOverlayChrome
      title="Manage logos"
      contextLabel={contextLabel}
      onClose={onClose}
      closeLabel="Done"
    >
      <div className="space-y-3">
        {items.map((item, index) => (
          <div
            key={String(item.id)}
            className="space-y-2 rounded-xl border border-border p-3 hover:bg-muted/20"
          >
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index === 0}
                aria-label="Move up"
                onClick={() => onChange(moveItem(items, index, 'up'))}
              >
                <ChevronUpIcon className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index >= items.length - 1}
                aria-label="Move down"
                onClick={() => onChange(moveItem(items, index, 'down'))}
              >
                <ChevronDownIcon className="size-4" />
              </Button>
              <span className="min-w-0 flex-1 text-sm font-medium">Logo {index + 1}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Edit alt text"
                onClick={() =>
                  onEditText(index, 'alt', 'Alt text', asString(item.alt))
                }
              >
                <PencilIcon className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Delete logo"
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                <Trash2Icon className="size-4" />
              </Button>
            </div>
            <BlockMediaPicker
              siteId={siteId}
              cropType={deviceCropType(imageDeviceMode)}
              label="Logo"
              imageId={resolveImageId(item, imageDeviceMode)}
              originalImageId={resolveOriginalImageId(item, imageDeviceMode)}
              className="aspect-auto h-20 w-full"
              onChange={(value) => {
                const next = [...items]
                next[index] = applyImageChange(item, imageDeviceMode, value)
                onChange(next)
              }}
            />
            <div className="space-y-1.5">
              <Label>Size</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={asString(item.size, 'medium')}
                onValueChange={(size) => {
                  if (!size) return
                  const next = [...items]
                  next[index] = { ...item, size }
                  onChange(next)
                }}
                className="flex w-full"
              >
                <ToggleGroupItem value="small" className="flex-1">
                  Small
                </ToggleGroupItem>
                <ToggleGroupItem value="medium" className="flex-1">
                  Medium
                </ToggleGroupItem>
                <ToggleGroupItem value="large" className="flex-1">
                  Large
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          className="w-full border-dashed"
          onClick={() =>
            onChange([
              ...items,
              {
                id: createId('logo'),
                imageId: null,
                originalImageId: null,
                size: 'medium',
                alt: '',
              },
            ])
          }
        >
          <PlusIcon className="size-4" />
          New logo
        </Button>
      </div>
    </EditorOverlayChrome>
  )
}

export function ManageFaqsPanel({
  contextLabel,
  items,
  onChange,
  onEditText,
  onClose,
}: {
  contextLabel?: string
  items: { id: string; question: string; answer: string }[]
  onChange: (items: { id: string; question: string; answer: string }[]) => void
  onEditText: (index: number, field: string, label: string, value: string) => void
  onClose: () => void
}) {
  return (
    <EditorOverlayChrome
      title="Manage FAQs"
      contextLabel={contextLabel}
      onClose={onClose}
      closeLabel="Done"
    >
      <div className="space-y-3">
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {items.map((item, index) => (
            <div key={item.id} className="px-3 py-3 hover:bg-muted/30">
              <div className="mb-2 flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  aria-label="Move up"
                  onClick={() => onChange(moveItem(items, index, 'up'))}
                >
                  <ChevronUpIcon className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index >= items.length - 1}
                  aria-label="Move down"
                  onClick={() => onChange(moveItem(items, index, 'down'))}
                >
                  <ChevronDownIcon className="size-4" />
                </Button>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {item.question || `FAQ ${index + 1}`}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Edit question"
                  onClick={() => onEditText(index, 'question', 'Question', item.question)}
                >
                  <PencilIcon className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete FAQ"
                  onClick={() => onChange(items.filter((_, i) => i !== index))}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </div>
              <button
                type="button"
                className="w-full rounded-md border border-dashed border-border px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted/40"
                onClick={() => onEditText(index, 'answer', 'Answer', item.answer)}
              >
                {item.answer || 'Add answer'}
              </button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full border-dashed"
          onClick={() =>
            onChange([
              ...items,
              {
                id: createId('faq'),
                question: 'New question',
                answer: 'Add an answer',
              },
            ])
          }
        >
          <PlusIcon className="size-4" />
          New FAQ
        </Button>
      </div>
    </EditorOverlayChrome>
  )
}

export function ManagePhrasesPanel({
  contextLabel,
  items,
  onChange,
  onEdit,
  onClose,
}: {
  contextLabel?: string
  items: { id: string; text: string; [key: string]: unknown }[]
  onChange: (items: { id: string; text: string; [key: string]: unknown }[]) => void
  onEdit: (index: number) => void
  onClose: () => void
}) {
  return (
    <EditorOverlayChrome
      title="Manage messages"
      contextLabel={contextLabel}
      onClose={onClose}
      closeLabel="Done"
    >
      <div className="space-y-3">
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {items.map((item, index) => (
            <div
              key={item.id}
              className="flex items-center gap-1 px-3 py-2.5 hover:bg-muted/30"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index === 0}
                aria-label="Move up"
                onClick={() => onChange(moveItem(items, index, 'up'))}
              >
                <ChevronUpIcon className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={index >= items.length - 1}
                aria-label="Move down"
                onClick={() => onChange(moveItem(items, index, 'down'))}
              >
                <ChevronDownIcon className="size-4" />
              </Button>
              <span className="min-w-0 flex-1 truncate text-sm">{item.text}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Edit message"
                onClick={() => onEdit(index)}
              >
                <PencilIcon className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={items.length <= 1}
                aria-label="Delete message"
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                <Trash2Icon className="size-4" />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full border-dashed"
          onClick={() =>
            onChange([...items, { id: createId('phrase'), text: 'New message' }])
          }
        >
          <PlusIcon className="size-4" />
          New message
        </Button>
      </div>
    </EditorOverlayChrome>
  )
}

export function CountdownExpiryPanel({
  title = 'Expiry',
  contextLabel,
  initialValue,
  onSave,
  onClose,
  onBack,
}: {
  title?: string
  contextLabel?: string
  initialValue: string
  onSave: (expiryAt: string) => void
  onClose: () => void
  onBack?: () => void
}) {
  const [value, setValue] = useState(toDatetimeLocalValue(initialValue))

  return (
    <EditorOverlayChrome
      title={title}
      contextLabel={contextLabel}
      onClose={onClose}
      onBack={onBack}
      onSave={() => onSave(expiryAtFromDatetimeLocal(value))}
    >
      <div className="space-y-2">
        <Label>Ends at</Label>
        <Input
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
    </EditorOverlayChrome>
  )
}

export function CatalogMultiSelectPanel({
  kind,
  title,
  contextLabel,
  selectedIds,
  max,
  onSave,
  onClose,
  onBack,
}: {
  kind: 'category' | 'product'
  title: string
  contextLabel?: string
  selectedIds: string[]
  max?: number
  onSave: (ids: string[]) => void
  onClose: () => void
  onBack?: () => void
}) {
  const { currencySymbol } = useSiteDashboardContext()
  const { siteId } = useSiteEditor()
  const [selected, setSelected] = useState(() => new Set(selectedIds))
  const [search, setSearch] = useState('')

  const { data: categoriesData, isPending: categoriesPending } = useCategories(
    siteId,
    { limit: 100, search: search || undefined },
    kind === 'category',
  )
  const { data: productsData, isPending: productsPending } = useCatalogProducts(
    siteId,
    { limit: 100, search: search || undefined },
    kind === 'product',
  )

  const items =
    kind === 'category'
      ? (categoriesData?.categories.map((c) => ({
          id: c._id,
          title: c.title || 'Untitled category',
          subtitle: `${c.productCount ?? 0} products`,
          imageId: c.bannerImage ?? null,
        })) ?? [])
      : (productsData?.products.map((p) => ({
          id: p._id,
          title: p.name || 'Untitled product',
          subtitle: p.price != null ? `${currencySymbol}${Number(p.price).toFixed(2)}` : undefined,
          imageId: p.images?.[0] ?? null,
        })) ?? [])

  const pending = kind === 'category' ? categoriesPending : productsPending
  const count = selected.size
  const noun = kind === 'category' ? 'categories' : 'products'

  return (
    <EditorOverlayChrome
      title={title}
      contextLabel={contextLabel}
      onClose={onClose}
      onBack={onBack}
      onSave={() => onSave([...selected])}
      saveLabel={max != null ? `Save (${count}/${max})` : count > 0 ? `Save (${count})` : 'Save'}
    >
      <div className="space-y-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={kind === 'category' ? 'Search categories' : 'Search products'}
        />
        <div className="max-h-[min(50vh,420px)] space-y-2 overflow-y-auto">
          {pending ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No {kind === 'category' ? 'categories' : 'products'} found
            </p>
          ) : (
            items.map((item) => {
              const isOn = selected.has(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                    isOn
                      ? 'border-foreground/20 bg-muted/30'
                      : 'border-border hover:bg-muted/40',
                  )}
                  onClick={() => {
                    setSelected((prev) => {
                      const next = new Set(prev)
                      if (next.has(item.id)) {
                        next.delete(item.id)
                        return next
                      }
                      if (max != null && next.size >= max) {
                        toast.error(`You can choose up to ${max} ${noun}`)
                        return prev
                      }
                      next.add(item.id)
                      return next
                    })
                  }}
                >
                  <CatalogProductThumbnail siteId={siteId} imageId={item.imageId} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{item.title}</span>
                    {item.subtitle ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.subtitle}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded border',
                      isOn
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border',
                    )}
                  >
                    {isOn ? '✓' : null}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </div>
    </EditorOverlayChrome>
  )
}

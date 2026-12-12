import { useEffect, useState } from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { ColorPicker } from '@/features/sites/dashboard/components/design/ColorPicker'
import { DEFAULT_WHEEL_COLOR, normalizeHex } from '@/features/sites/dashboard/lib/color'
import { CatalogProductThumbnail } from '../../components/store/CatalogProductThumbnail'
import { useCategoriesByIds } from '../../hooks/useCategories'
import { useCatalogProductsByIds } from '../../hooks/useCollections'
import {
  BlockSettingsRow,
  InlineReorderControls,
  MoreSettingsButton,
  RatingStepper
} from '../components/block-card-controls'
import { BlockMediaPicker, EditableText } from '../components/editor-hit-targets'
import { createId, useSiteEditorCanvas } from '../context/SiteEditorContext'
import { getButtonLinkLabel } from '../lib/button-action'
import { applyMediaChange, resolveVideoId } from '../lib/block-media'
import {
  applyImageChange,
  deviceCropType,
  getCategoryImageOverridesFieldKey,
  resolveCategoryOverrideImageId,
  resolveImageId,
  resolveOriginalImageId,
} from '../lib/image-device'
import {
  formatExpiryAtLabel,
  getCountdownPreviewParts,
  isExpiryPassed,
  resolveBlockExpiryAt
} from '../lib/countdown-expiry-utils'
import { normalizeTestimonialRating } from '../lib/testimonial-rating'
import { createTemplatedAccessors } from '../lib/text-style'
import { getSlideAlignmentInitial } from '../lib/slide-settings'
import type { ButtonAction, EditorBlock, EditorPanel } from '../lib/types'
import { BLOCK_META, registerBlock, getRegisteredBlock, getRegisteredBlockMeta } from '../lib/block-registry'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

function asString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function blockContextLabel(type: string) {
  return getRegisteredBlockMeta(type)?.title ?? BLOCK_META[type]?.title ?? type
}

function moveIdList(ids: string[], index: number, direction: 'up' | 'down'): string[] {
  const to = direction === 'up' ? index - 1 : index + 1
  if (to < 0 || to >= ids.length) return ids
  const next = [...ids]
  ;[next[index], next[to]] = [next[to], next[index]]
  return next
}

function clampIndex(index: number, length: number) {
  if (length <= 0) return 0
  return Math.min(Math.max(0, index), length - 1)
}

function openItemMoreSettings(
  openPanel: (panel: EditorPanel) => void,
  blockId: string,
  under: string,
  itemIndex: number,
  contextLabel: string,
) {
  openPanel({ kind: 'custom-fields', blockId, under, itemIndex, contextLabel })
}

function ManageRowButton({
  label,
  onClick,
  variant = 'default'
}: {
  label: string
  onClick: () => void
  variant?: 'default' | 'dashed'
}) {
  if (variant === 'dashed') {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={onClick}
        className="mt-3 h-auto w-full gap-2 border-dashed border-border bg-background px-3 py-5 text-base font-semibold text-muted-foreground shadow-none"
      >
        <PlusIcon className="size-5" />
        {label}
      </Button>
    )
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className="mt-3 h-auto w-full px-3 py-2.5"
    >
      {label}
    </Button>
  )
}

function BackgroundColorField({
  value,
  onChange
}: {
  value: string
  onChange: (next: string) => void
}) {
  const hex = normalizeHex(value) ?? DEFAULT_WHEEL_COLOR
  return (
    <div className="space-y-2">
      <Label>Background colour</Label>
      <ColorPicker value={hex} title="Background colour" onChange={(next) => onChange(next.hex)} />
    </div>
  )
}

function SectionCard({
  children,
  className
}: {
  children: React.ReactNode
  className?: string
}) {
  return <div className={cn('space-y-2 bg-card p-4', className)}>{children}</div>
}

function HeroBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openButtonEdit, updateBlockData, siteId, imageDeviceMode } =
    useSiteEditorCanvas()
  const d = block.data
  return (
    <SectionCard>
      <BlockMediaPicker
        siteId={siteId}
        label="Banner Media"
        allowVideo
        cropType={deviceCropType(imageDeviceMode)}
        imageId={resolveImageId(d, imageDeviceMode)}
        originalImageId={resolveOriginalImageId(d, imageDeviceMode)}
        videoId={resolveVideoId(d)}
        onChange={(value) =>
          updateBlockData(block.id, applyMediaChange(d, imageDeviceMode, value))
        }
      />
      <EditableText
        className="text-2xl font-semibold"
        value={asString(d.headline)}
        onClick={() =>
          openTextEdit(block.id, 'headline', 'Headline', asString(d.headline), {
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
      <EditableText
        className="text-sm text-muted-foreground"
        value={asString(d.subtext)}
        onClick={() =>
          openTextEdit(block.id, 'subtext', 'Subtext', asString(d.subtext), {
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
      <BlockSettingsRow
        label="Button"
        value={getButtonLinkLabel(d.buttonAction)}
        actionLabel="Link Button"
        onAction={() =>
          openButtonEdit(block.id, {
            buttonText: asString(d.buttonText, 'Shop Now'),
            buttonAction: d.buttonAction as ButtonAction,
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
    </SectionCard>
  )
}

function HeroCarouselBlock({ block }: { block: EditorBlock }) {
  const {
    openTextEdit,
    openButtonEdit,
    openPanel,
    updateBlockData,
    siteId,
    templateId,
    imageDeviceMode,
  } = useSiteEditorCanvas()
  const { getTemplatedValue } = createTemplatedAccessors(templateId)
  const slides = (block.data.slides as Record<string, unknown>[]) ?? []
  const [index, setIndex] = useState(0)
  const safeIndex = clampIndex(index, slides.length)
  useEffect(() => {
    if (index !== safeIndex) setIndex(safeIndex)
  }, [index, safeIndex])
  const slide = slides[safeIndex]
  if (!slide) {
    return (
      <SectionCard>
        <ManageRowButton
          label="Manage Slides"
          onClick={() =>
            openPanel({
              kind: 'manage-slides',
              blockId: block.id,
              contextLabel: blockContextLabel(block.type),
            })
          }
        />
      </SectionCard>
    )
  }
  return (
    <SectionCard>
      <div className="mb-2 flex items-center justify-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Previous slide"
          disabled={safeIndex <= 0}
          onClick={() => setIndex((i) => i - 1)}
        >
          <ChevronLeftIcon className="size-4" />
        </Button>
        <span className="text-xs text-muted-foreground">
          {safeIndex + 1} / {slides.length}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Next slide"
          disabled={safeIndex >= slides.length - 1}
          onClick={() => setIndex((i) => i + 1)}
        >
          <ChevronRightIcon className="size-4" />
        </Button>
      </div>
      <BlockMediaPicker
        siteId={siteId}
        label="Slide Media"
        allowVideo
        cropType={deviceCropType(imageDeviceMode)}
        imageId={resolveImageId(slide, imageDeviceMode)}
        originalImageId={resolveOriginalImageId(slide, imageDeviceMode)}
        videoId={resolveVideoId(slide)}
        onChange={(value) => {
          const next = [...slides]
          next[safeIndex] = applyMediaChange(slide, imageDeviceMode, value)
          updateBlockData(block.id, { slides: next })
        }}
      />
      <EditableText
        className="text-xl font-semibold"
        value={asString(slide.headline)}
        onClick={() =>
          openTextEdit(
            block.id,
            'headline',
            'Headline',
            asString(slide.headline),
            {
              listKey: 'slides',
              itemIndex: safeIndex,
              contextLabel: `Slide ${safeIndex + 1}`,
            },
          )
        }
      />
      <EditableText
        className="text-sm text-muted-foreground"
        value={asString(slide.description)}
        onClick={() =>
          openTextEdit(
            block.id,
            'description',
            'Description',
            asString(slide.description),
            {
              listKey: 'slides',
              itemIndex: safeIndex,
              contextLabel: `Slide ${safeIndex + 1}`,
            },
          )
        }
      />
      <BlockSettingsRow
        label="Button"
        value={getButtonLinkLabel(slide.buttonAction)}
        actionLabel="Link Button"
        onAction={() =>
          openButtonEdit(block.id, {
            buttonText: asString(slide.buttonText, 'Shop Now'),
            buttonAction: slide.buttonAction as ButtonAction,
            itemIndex: safeIndex,
            fieldPrefix: 'slides',
            contextLabel: `Slide ${safeIndex + 1}`,
          })
        }
      />
      <BlockSettingsRow
        label="Alignment"
        value={getSlideAlignmentInitial(slide.alignment, getTemplatedValue)}
        actionLabel="Slide Settings"
        onAction={() =>
          openPanel({
            kind: 'slide-settings',
            blockId: block.id,
            slideIndex: safeIndex,
            contextLabel: `Slide ${safeIndex + 1}`,
          })
        }
      />
      <ManageRowButton
        label="Manage Slides"
        onClick={() =>
          openPanel({
            kind: 'manage-slides',
            blockId: block.id,
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
    </SectionCard>
  )
}

function FeaturedCategoriesBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openPanel, updateBlockData, siteId } = useSiteEditorCanvas()
  const ids = (block.data.categoryIds as string[]) ?? []
  const { data: categories = [], isSuccess } = useCategoriesByIds(siteId, ids, ids.length > 0)
  const byId = new Map(categories.map((c) => [c._id, c]))
  const selected = ids
    .map((id) => {
      const c = byId.get(id)
      if (!c) return null
      return {
        id,
        title: c.title,
        bannerImage: c.bannerImage || null,
        productCount: c.productCount ?? 0,
      }
    })
    .filter((c): c is NonNullable<typeof c> => c != null)
  const selectedIds = selected.map((c) => c.id)

  return (
    <SectionCard>
      <EditableText
        label="Title"
        className="text-lg font-semibold"
        value={asString(block.data.title, 'Featured Categories')}
        onClick={() =>
          openTextEdit(block.id, 'title', 'Title', asString(block.data.title, 'Featured Categories'))
        }
      />
      {ids.length === 0 || (isSuccess && selected.length === 0) ? (
        <ManageRowButton
          variant="dashed"
          label="Add Category"
          onClick={() => openPanel({ kind: 'category-selector', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
        />
      ) : selected.length > 0 ? (
        <>
          <div className="space-y-2">
            {selected.map((c, index) => (
              <div
                key={c.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2"
              >
                <CatalogProductThumbnail
                  siteId={siteId}
                  imageId={c.bannerImage}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.productCount} products
                  </p>
                </div>
                <InlineReorderControls
                  index={index}
                  total={selected.length}
                  onMove={(direction) =>
                    updateBlockData(block.id, {
                      categoryIds: moveIdList(selectedIds, index, direction),
                    })
                  }
                  onRemove={() =>
                    updateBlockData(block.id, {
                      categoryIds: selectedIds.filter((id) => id !== c.id),
                    })
                  }
                />
              </div>
            ))}
          </div>
          <ManageRowButton
            label="Add More"
            onClick={() => openPanel({ kind: 'category-selector', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
          />
        </>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">Loading…</p>
      )}
    </SectionCard>
  )
}

function FeaturedProductsBlock({ block }: { block: EditorBlock }) {
  const { currencySymbol } = useSiteDashboardContext()
  const { openTextEdit, openPanel, updateBlockData, siteId } = useSiteEditorCanvas()
  const ids = (block.data.productIds as string[]) ?? []
  const { data: products = [], isSuccess } = useCatalogProductsByIds(siteId, ids, ids.length > 0)
  const byId = new Map(products.map((p) => [p._id, p]))
  const selected = ids
    .map((id) => {
      const p = byId.get(id)
      if (!p) return null
      return {
        id,
        name: p.name,
        imageId: p.images?.[0] ?? null,
        price: Number(p.price ?? 0),
      }
    })
    .filter((p): p is NonNullable<typeof p> => p != null)
  const selectedIds = selected.map((p) => p.id)

  return (
    <SectionCard>
      <EditableText
        label="Title"
        className="text-lg font-semibold"
        value={asString(block.data.title, 'Featured Products')}
        onClick={() =>
          openTextEdit(block.id, 'title', 'Title', asString(block.data.title, 'Featured Products'))
        }
      />
      {ids.length === 0 || (isSuccess && selected.length === 0) ? (
        <ManageRowButton
          variant="dashed"
          label="Add Product"
          onClick={() => openPanel({ kind: 'product-selector', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
        />
      ) : selected.length > 0 ? (
        <>
          <div className="space-y-2">
            {selected.map((p, index) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2"
              >
                <CatalogProductThumbnail
                  siteId={siteId}
                  imageId={p.imageId}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{currencySymbol}{p.price.toFixed(2)}</p>
                </div>
                <InlineReorderControls
                  index={index}
                  total={selected.length}
                  onMove={(direction) =>
                    updateBlockData(block.id, {
                      productIds: moveIdList(selectedIds, index, direction),
                    })
                  }
                  onRemove={() =>
                    updateBlockData(block.id, {
                      productIds: selectedIds.filter((id) => id !== p.id),
                    })
                  }
                />
              </div>
            ))}
          </div>
          <ManageRowButton
            label="Add More"
            onClick={() => openPanel({ kind: 'product-selector', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
          />
        </>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">Loading…</p>
      )}
    </SectionCard>
  )
}

function SimpleGridCollageBlock({ block }: { block: EditorBlock }) {
  const {
    openTextEdit,
    openButtonEdit,
    openPanel,
    updateBlockData,
    siteId,
    templateId,
    imageDeviceMode,
  } = useSiteEditorCanvas()
  const { getTemplatedValue } = createTemplatedAccessors(templateId)
  const items = (block.data.items as Record<string, unknown>[]) ?? []
  const [index, setIndex] = useState(0)
  const safeIndex = clampIndex(index, items.length)
  useEffect(() => {
    if (index !== safeIndex) setIndex(safeIndex)
  }, [index, safeIndex])
  const item = items[safeIndex]
  return (
    <SectionCard>
      <EditableText
        className="text-lg font-semibold"
        value={asString(block.data.title, 'Shop Favorite Collections')}
        onClick={() =>
          openTextEdit(
            block.id,
            'title',
            'Title',
            asString(block.data.title, 'Shop Favorite Collections'),
          )
        }
      />
      <EditableText
        className="text-sm text-muted-foreground"
        value={asString(block.data.subtitle)}
        onClick={() =>
          openTextEdit(block.id, 'subtitle', 'Subtitle', asString(block.data.subtitle))
        }
      />
      {item ? (
        <>
          <div className="flex items-center justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Previous spotlight"
              disabled={safeIndex <= 0}
              onClick={() => setIndex((i) => i - 1)}
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <span className="text-xs text-muted-foreground">
              {safeIndex + 1} / {items.length}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Next spotlight"
              disabled={safeIndex >= items.length - 1}
              onClick={() => setIndex((i) => i + 1)}
            >
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
          <BlockMediaPicker
            siteId={siteId}
            label="Collage Media"
            allowVideo
            cropType={deviceCropType(imageDeviceMode)}
            imageId={resolveImageId(item, imageDeviceMode)}
            originalImageId={resolveOriginalImageId(item, imageDeviceMode)}
            videoId={resolveVideoId(item)}
            onChange={(value) => {
              const next = [...items]
              next[safeIndex] = applyMediaChange(item, imageDeviceMode, value)
              updateBlockData(block.id, { items: next })
            }}
          />
          <EditableText
            className="font-semibold"
            value={asString(item.headline)}
            onClick={() =>
              openTextEdit(
                block.id,
                'headline',
                'Headline',
                asString(item.headline),
                { listKey: 'items', itemIndex: safeIndex },
              )
            }
          />
          <EditableText
            className="text-sm text-muted-foreground"
            value={asString(item.subheading)}
            onClick={() =>
              openTextEdit(
                block.id,
                'subheading',
                'Subheading',
                asString(item.subheading),
                { listKey: 'items', itemIndex: safeIndex },
              )
            }
          />
          <BlockSettingsRow
            label="Destination"
            value={getButtonLinkLabel(item.buttonAction)}
            actionLabel="Configure Link"
            onAction={() =>
              openButtonEdit(block.id, {
                buttonText: asString(item.buttonText, 'Shop Now'),
                buttonAction: item.buttonAction as ButtonAction,
                itemIndex: safeIndex,
                fieldPrefix: 'items',
                contextLabel: blockContextLabel(block.type),
              })
            }
          />
          <BlockSettingsRow
            label="Alignment"
            value={getSlideAlignmentInitial(item.alignment, getTemplatedValue)}
            actionLabel="Item Settings"
            onAction={() =>
              openPanel({
                kind: 'slide-settings',
                blockId: block.id,
                slideIndex: safeIndex,
                contextLabel: `Item ${safeIndex + 1}`,
              })
            }
          />
          <MoreSettingsButton
            onClick={() =>
              openItemMoreSettings(openPanel, block.id, 'items', safeIndex, `Item ${safeIndex + 1}`)
            }
          />
        </>
      ) : null}
      <ManageRowButton
        label="Manage Collage Items"
        onClick={() =>
          openPanel({
            kind: 'manage-slides',
            blockId: block.id,
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
    </SectionCard>
  )
}

function FullWidthSpotlightBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openButtonEdit, updateBlockData, siteId, imageDeviceMode } =
    useSiteEditorCanvas()
  const d = block.data
  return (
    <SectionCard>
      <BlockMediaPicker
        siteId={siteId}
        allowVideo
        cropType={deviceCropType(imageDeviceMode)}
        imageId={resolveImageId(d, imageDeviceMode)}
        originalImageId={resolveOriginalImageId(d, imageDeviceMode)}
        videoId={resolveVideoId(d)}
        onChange={(value) =>
          updateBlockData(block.id, applyMediaChange(d, imageDeviceMode, value))
        }
      />
      <EditableText
        className="text-xl font-semibold"
        value={asString(d.headline)}
        onClick={() =>
          openTextEdit(block.id, 'headline', 'Headline', asString(d.headline))
        }
      />
      <EditableText
        className="text-sm text-muted-foreground"
        value={asString(d.subheading)}
        onClick={() =>
          openTextEdit(block.id, 'subheading', 'Subheading', asString(d.subheading))
        }
      />
      <BlockSettingsRow
        label="Button"
        value={getButtonLinkLabel(d.buttonAction)}
        actionLabel="Link Button"
        onAction={() =>
          openButtonEdit(block.id, {
            buttonText: asString(d.buttonText, 'Explore'),
            buttonAction: d.buttonAction as ButtonAction,
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
    </SectionCard>
  )
}

function SplitSpotlightBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openButtonEdit, updateBlockData, siteId, imageDeviceMode } =
    useSiteEditorCanvas()
  const d = block.data
  return (
    <SectionCard>
      <div className="grid grid-cols-2 gap-3">
        <BlockMediaPicker
          siteId={siteId}
          allowVideo
          className="aspect-square"
          cropType={deviceCropType(imageDeviceMode)}
          imageId={resolveImageId(d, imageDeviceMode)}
          originalImageId={resolveOriginalImageId(d, imageDeviceMode)}
          videoId={resolveVideoId(d)}
          onChange={(value) =>
            updateBlockData(block.id, applyMediaChange(d, imageDeviceMode, value))
          }
        />
        <div className="space-y-2">
          <EditableText
            className="text-xs font-semibold tracking-wide uppercase"
            value={asString(d.overline, 'BRAND NEW')}
            onClick={() =>
              openTextEdit(block.id, 'overline', 'Overline', asString(d.overline, 'BRAND NEW'))
            }
          />
          <EditableText
            className="text-lg font-semibold"
            value={asString(d.headline)}
            onClick={() =>
              openTextEdit(block.id, 'headline', 'Headline', asString(d.headline))
            }
          />
          <EditableText
            className="text-sm text-muted-foreground"
            value={asString(d.subheading)}
            onClick={() =>
              openTextEdit(block.id, 'subheading', 'Subheading', asString(d.subheading))
            }
          />
        </div>
      </div>
      <BlockSettingsRow
        label="Button"
        value={getButtonLinkLabel(d.buttonAction)}
        actionLabel="Link Button"
        onAction={() =>
          openButtonEdit(block.id, {
            buttonText: asString(d.buttonText, 'Shop Now'),
            buttonAction: d.buttonAction as ButtonAction,
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
    </SectionCard>
  )
}

function SideBySideSpotlightBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openButtonEdit, openPanel, updateBlockData, siteId, imageDeviceMode } =
    useSiteEditorCanvas()
  const items = (block.data.items as Record<string, unknown>[]) ?? []
  return (
    <SectionCard>
      <div className="grid grid-cols-2 gap-3">
        {items.map((item, index) => (
          <div key={String(item.id)} className="min-w-0 space-y-2">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Panel {index + 1}
            </p>
            <BlockMediaPicker
              siteId={siteId}
              allowVideo
              cropType={deviceCropType(imageDeviceMode)}
              imageId={resolveImageId(item, imageDeviceMode)}
              originalImageId={resolveOriginalImageId(item, imageDeviceMode)}
              videoId={resolveVideoId(item)}
              onChange={(value) => {
                const next = [...items]
                next[index] = applyMediaChange(item, imageDeviceMode, value)
                updateBlockData(block.id, { items: next })
              }}
            />
            <EditableText
              className="font-semibold"
              value={asString(item.headline)}
              onClick={() =>
                openTextEdit(
                  block.id,
                  'headline',
                  'Headline',
                  asString(item.headline),
                  { listKey: 'items', itemIndex: index },
                )
              }
            />
            <EditableText
              className="text-sm text-muted-foreground"
              value={asString(item.subheading)}
              onClick={() =>
                openTextEdit(
                  block.id,
                  'subheading',
                  'Subheading',
                  asString(item.subheading),
                  { listKey: 'items', itemIndex: index },
                )
              }
            />
            <BlockSettingsRow
              label="Button"
              value={getButtonLinkLabel(item.buttonAction)}
              actionLabel="Link"
              onAction={() =>
                openButtonEdit(block.id, {
                  buttonText: asString(item.buttonText, 'Explore'),
                  buttonAction: item.buttonAction as ButtonAction,
                  itemIndex: index,
                  fieldPrefix: 'items',
                  contextLabel: blockContextLabel(block.type),
                })
              }
            />
            <MoreSettingsButton
              onClick={() =>
                openItemMoreSettings(openPanel, block.id, 'items', index, `Panel ${index + 1}`)
              }
            />
          </div>
        ))}
      </div>
    </SectionCard>
  )
}

function SimpleCategoryBubblesBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openPanel, updateBlockData, siteId, imageDeviceMode } =
    useSiteEditorCanvas()
  const ids = (block.data.categoryIds as string[]) ?? []
  const overridesKey = getCategoryImageOverridesFieldKey(imageDeviceMode)
  const modeOverrides =
    (block.data[overridesKey] as Record<string, string | null | undefined>) ?? {}
  const { data: categories = [], isSuccess } = useCategoriesByIds(siteId, ids, ids.length > 0)
  const byId = new Map(categories.map((c) => [c._id, c]))
  const selected = ids
    .map((id) => {
      const c = byId.get(id)
      if (!c) return null
      return {
        id,
        title: c.title,
        bannerImage: c.bannerImage || null,
      }
    })
    .filter((c): c is NonNullable<typeof c> => c != null)
  const selectedIds = selected.map((c) => c.id)

  return (
    <SectionCard>
      <EditableText
        label="Title"
        className="text-center text-lg font-semibold"
        value={asString(block.data.title, 'Shop By Category')}
        onClick={() =>
          openTextEdit(block.id, 'title', 'Title', asString(block.data.title, 'Shop By Category'))
        }
      />
      <EditableText
        label="Subtitle"
        className="text-center text-sm text-muted-foreground"
        value={asString(block.data.subtitle)}
        onClick={() =>
          openTextEdit(block.id, 'subtitle', 'Subtitle', asString(block.data.subtitle))
        }
      />
      <div className="space-y-3">
        {ids.length === 0 || (isSuccess && selected.length === 0) ? (
          <ManageRowButton
            variant="dashed"
            label="Add Category"
            onClick={() => openPanel({ kind: 'category-selector', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
          />
        ) : selected.length > 0 ? (
          selected.map((c, index) => {
            const imageId = resolveCategoryOverrideImageId(
              block.data,
              c.id,
              imageDeviceMode,
              c.bannerImage,
            )
            return (
              <div
                key={c.id}
                className="flex items-center gap-3 rounded-lg border border-border p-2"
              >
                <div className="w-16 shrink-0">
                  <BlockMediaPicker
                    siteId={siteId}
                    className="aspect-square rounded-full"
                    label={c.title}
                    cropType={deviceCropType(imageDeviceMode)}
                    imageId={imageId}
                    onChange={(value) => {
                      updateBlockData(block.id, {
                        [overridesKey]: {
                          ...modeOverrides,
                          [c.id]: value?.imageId ?? null,
                        },
                      })
                    }}
                  />
                </div>
                <span className="min-w-0 flex-1 text-sm font-medium">{c.title}</span>
                <InlineReorderControls
                  index={index}
                  total={selected.length}
                  onMove={(direction) =>
                    updateBlockData(block.id, {
                      categoryIds: moveIdList(selectedIds, index, direction),
                    })
                  }
                  onRemove={() => {
                    const nextDesktop = {
                      ...((block.data.categoryImageOverrides as Record<string, string>) ?? {}),
                    }
                    const nextTab = {
                      ...((block.data.categoryImageOverrides_tab as Record<string, string>) ?? {}),
                    }
                    const nextMobile = {
                      ...((block.data.categoryImageOverrides_mobile as Record<string, string>) ??
                        {}),
                    }
                    delete nextDesktop[c.id]
                    delete nextTab[c.id]
                    delete nextMobile[c.id]
                    updateBlockData(block.id, {
                      categoryIds: selectedIds.filter((id) => id !== c.id),
                      categoryImageOverrides: nextDesktop,
                      categoryImageOverrides_tab: nextTab,
                      categoryImageOverrides_mobile: nextMobile,
                    })
                  }}
                />
              </div>
            )
          })
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">Loading…</p>
        )}
      </div>
      {selected.length > 0 ? (
        <ManageRowButton
          label="Add More"
          onClick={() => openPanel({ kind: 'category-selector', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
        />
      ) : null}
    </SectionCard>
  )
}

function SimpleStatementBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit } = useSiteEditorCanvas()
  return (
    <SectionCard className="text-center">
      <EditableText
        className="mx-auto max-w-lg text-base leading-relaxed font-medium"
        value={asString(block.data.statement)}
        onClick={() =>
          openTextEdit(block.id, 'statement', 'Statement', asString(block.data.statement))
        }
      />
      <EditableText
        className="mx-auto text-sm text-muted-foreground"
        value={asString(block.data.attribution)}
        onClick={() =>
          openTextEdit(block.id, 'attribution', 'Attribution', asString(block.data.attribution))
        }
      />
    </SectionCard>
  )
}

function SimpleTitleDescriptionBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit } = useSiteEditorCanvas()
  return (
    <SectionCard className="text-center">
      <EditableText
        className="text-2xl font-semibold"
        value={asString(block.data.title)}
        onClick={() => openTextEdit(block.id, 'title', 'Title', asString(block.data.title))}
      />
      <EditableText
        className="mx-auto max-w-lg text-sm leading-relaxed text-muted-foreground"
        value={asString(block.data.description)}
        onClick={() =>
          openTextEdit(block.id, 'description', 'Description', asString(block.data.description))
        }
      />
    </SectionCard>
  )
}

function SplitInfoSectionBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, updateBlockData, siteId, imageDeviceMode } = useSiteEditorCanvas()
  const d = block.data
  return (
    <SectionCard>
      <div className="grid grid-cols-2 gap-3">
        <BlockMediaPicker
          siteId={siteId}
          allowVideo
          className="aspect-square"
          cropType={deviceCropType(imageDeviceMode)}
          imageId={resolveImageId(d, imageDeviceMode)}
          originalImageId={resolveOriginalImageId(d, imageDeviceMode)}
          videoId={resolveVideoId(d)}
          onChange={(value) =>
            updateBlockData(block.id, applyMediaChange(d, imageDeviceMode, value))
          }
        />
        <div className="space-y-2">
          <EditableText
            className="text-xs font-semibold tracking-wide uppercase"
            value={asString(d.overline, 'ABOUT US')}
            onClick={() =>
              openTextEdit(block.id, 'overline', 'Overline', asString(d.overline, 'ABOUT US'))
            }
          />
          <EditableText
            className="text-lg font-semibold"
            value={asString(d.headline)}
            onClick={() =>
              openTextEdit(block.id, 'headline', 'Headline', asString(d.headline))
            }
          />
          <EditableText
            className="text-sm text-muted-foreground"
            value={asString(d.description)}
            onClick={() =>
              openTextEdit(block.id, 'description', 'Description', asString(d.description))
            }
          />
        </div>
      </div>
    </SectionCard>
  )
}

function FocusedTestimonialBlock({ block }: { block: EditorBlock }) {
  const { openPanel, openTextEdit, updateBlockData } = useSiteEditorCanvas()
  const items = (block.data.testimonials as Record<string, unknown>[]) ?? []
  const [index, setIndex] = useState(0)
  const safeIndex = clampIndex(index, items.length)
  const item = items[safeIndex]
  const rating = normalizeTestimonialRating(item?.rating)

  useEffect(() => {
    if (index !== safeIndex) setIndex(safeIndex)
  }, [index, safeIndex])

  const patchCurrent = (patch: Record<string, unknown>) => {
    if (!item) return
    const next = [...items]
    next[safeIndex] = { ...item, ...patch }
    updateBlockData(block.id, { testimonials: next })
  }

  return (
    <SectionCard className="text-center">
      {item ? (
        <>
          <div className="mb-2 flex items-center justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Previous testimonial"
              disabled={safeIndex <= 0}
              onClick={() => setIndex((i) => i - 1)}
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <span className="text-xs text-muted-foreground">
              {safeIndex + 1} / {items.length}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Next testimonial"
              disabled={safeIndex >= items.length - 1}
              onClick={() => setIndex((i) => i + 1)}
            >
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
          <RatingStepper value={rating} onChange={(next) => patchCurrent({ rating: next })} />
          <EditableText
            className="mx-auto mt-3 max-w-lg text-sm leading-relaxed"
            value={asString(item.quote)}
            onClick={() =>
              openTextEdit(block.id, 'quote', 'Quote', asString(item.quote), {
                listKey: 'testimonials',
                itemIndex: safeIndex
              })
            }
          />
          <EditableText
            className="mt-2 text-sm font-medium"
            value={asString(item.attribution)}
            onClick={() =>
              openTextEdit(
                block.id,
                'attribution',
                'Attribution',
                asString(item.attribution),
                { listKey: 'testimonials', itemIndex: safeIndex },
              )
            }
          />
          <MoreSettingsButton
            onClick={() =>
              openItemMoreSettings(
                openPanel,
                block.id,
                'testimonials',
                safeIndex,
                `Testimonial ${safeIndex + 1}`,
              )
            }
          />
        </>
      ) : null}
      <ManageRowButton
        label="Manage Testimonials"
        onClick={() => openPanel({ kind: 'manage-testimonials', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
      />
    </SectionCard>
  )
}

function LogoCarouselBlock({ block }: { block: EditorBlock }) {
  const { openPanel, openTextEdit, updateBlockData, siteId, imageDeviceMode } =
    useSiteEditorCanvas()
  const logos = (block.data.logos as Record<string, unknown>[]) ?? []
  const logoHeightClass = (size?: string) =>
    size === 'small' ? 'h-10' : size === 'large' ? 'h-[72px]' : 'h-14'

  return (
    <SectionCard>
      {logos.length === 0 ? (
        <ManageRowButton
          variant="dashed"
          label="Add Logo"
          onClick={() => {
            updateBlockData(block.id, {
              logos: [
                ...logos,
                {
                  id: createId('logo'),
                  imageId: null,
                  originalImageId: null,
                  size: 'medium',
                  alt: 'Partner logo',
                },
              ]
            })
            openPanel({ kind: 'manage-logos', blockId: block.id, contextLabel: blockContextLabel(block.type) })
          }}
        />
      ) : (
        <>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {logos.map((logo, index) => (
              <div key={String(logo.id)} className="w-28 shrink-0 space-y-1">
                <BlockMediaPicker
                  siteId={siteId}
                  className={cn(
                    'aspect-auto w-full',
                    logoHeightClass(typeof logo.size === 'string' ? logo.size : undefined),
                  )}
                  label="Logo"
                  cropType={deviceCropType(imageDeviceMode)}
                  imageId={resolveImageId(logo, imageDeviceMode)}
                  originalImageId={resolveOriginalImageId(logo, imageDeviceMode)}
                  onChange={(value) => {
                    const next = [...logos]
                    next[index] = applyImageChange(logo, imageDeviceMode, value)
                    updateBlockData(block.id, { logos: next })
                  }}
                />
                <EditableText
                  className="truncate text-center text-xs text-muted-foreground"
                  value={asString(logo.alt, 'Partner logo')}
                  onClick={() =>
                    openTextEdit(
                      block.id,
                      'alt',
                      'Alt text',
                      asString(logo.alt, 'Partner logo'),
                      { listKey: 'logos', itemIndex: index },
                    )
                  }
                />
                <MoreSettingsButton
                  compact
                  onClick={() =>
                    openItemMoreSettings(openPanel, block.id, 'logos', index, `Logo ${index + 1}`)
                  }
                />
              </div>
            ))}
          </div>
          <ManageRowButton
            label="Manage Logos"
            onClick={() => openPanel({ kind: 'manage-logos', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
          />
        </>
      )}
    </SectionCard>
  )
}

function FaqSectionBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openPanel, updateBlockData } = useSiteEditorCanvas()
  const items = (block.data.items as { id: string; question: string; answer: string }[]) ?? []
  const [openIndex, setOpenIndex] = useState<number | null>(0)
  return (
    <SectionCard>
      <EditableText
        className="text-center text-xl font-semibold"
        value={asString(block.data.title, 'Frequently Asked')}
        onClick={() =>
          openTextEdit(block.id, 'title', 'Title', asString(block.data.title, 'Frequently Asked'))
        }
      />
      <div className="divide-y divide-border rounded-lg border border-border">
        {items.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">No FAQs yet</p>
        ) : (
          items.map((item, index) => (
            <div key={item.id}>
              <div className="flex items-start gap-2 px-3 py-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="mt-0.5 shrink-0"
                  onClick={() => setOpenIndex(openIndex === index ? null : index)}
                  aria-label="Toggle FAQ"
                >
                  <PlusIcon
                    className={`size-4 transition ${openIndex === index ? 'rotate-45' : ''}`}
                  />
                </Button>
                <div className="min-w-0 flex-1 space-y-1">
                  <EditableText
                    className="text-sm font-medium"
                    value={item.question}
                    onClick={() =>
                      openTextEdit(block.id, 'question', 'Question', item.question, {
                        listKey: 'items',
                        itemIndex: index
                      })
                    }
                  />
                  {openIndex === index ? (
                    <EditableText
                      className="text-sm text-muted-foreground"
                      value={item.answer}
                      onClick={() =>
                        openTextEdit(block.id, 'answer', 'Answer', item.answer, {
                          listKey: 'items',
                          itemIndex: index
                        })
                      }
                    />
                  ) : null}
                </div>
              </div>
              <div className="px-3 pb-3">
                <MoreSettingsButton
                  onClick={() =>
                    openItemMoreSettings(openPanel, block.id, 'items', index, `FAQ ${index + 1}`)
                  }
                />
              </div>
            </div>
          ))
        )}
      </div>
      {items.length === 0 ? (
        <ManageRowButton
          label="Add FAQ"
          onClick={() => {
            updateBlockData(block.id, {
              items: [
                ...items,
                { id: createId('faq'), question: 'New question', answer: 'New answer' },
              ]
            })
          }}
        />
      ) : null}
      <ManageRowButton
        label="Manage FAQs"
        onClick={() => openPanel({ kind: 'manage-faqs', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
      />
    </SectionCard>
  )
}

function InfiniteScrollingTextBlock({ block }: { block: EditorBlock }) {
  const { openPanel, openTextEdit, updateBlockData } = useSiteEditorCanvas()
  const phrases = (block.data.phrases as { id: string; text: string }[]) ?? []
  return (
    <SectionCard className="p-0!">
      <div className="overflow-hidden border-y border-border py-3">
        <div className="flex flex-wrap gap-3 px-4">
          {phrases.length === 0 ? (
            <span className="text-sm text-muted-foreground">No messages yet</span>
          ) : (
            phrases.map((p, index) => (
              <div key={p.id} className="w-44 space-y-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto w-full rounded-md bg-muted/40 px-3 py-1.5 font-mono font-normal"
                  onClick={() =>
                    openTextEdit(block.id, 'text', 'Message', p.text, {
                      listKey: 'phrases',
                      itemIndex: index
                    })
                  }
                >
                  {p.text}
                </Button>
                <MoreSettingsButton
                  compact
                  onClick={() =>
                    openItemMoreSettings(
                      openPanel,
                      block.id,
                      'phrases',
                      index,
                      `Message ${index + 1}`,
                    )
                  }
                />
              </div>
            ))
          )}
        </div>
      </div>
      <div className="space-y-2 p-4 pt-3">
        {phrases.length === 0 ? (
          <ManageRowButton
            label="Add Message"
            onClick={() =>
              updateBlockData(block.id, {
                phrases: [...phrases, { id: createId('phrase'), text: 'New message' }]
              })
            }
          />
        ) : null}
        <ManageRowButton
          label="Manage Messages"
          onClick={() => openPanel({ kind: 'manage-scrolling-text', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
        />
      </div>
    </SectionCard>
  )
}

function CountdownUnits({ expiryAt }: { expiryAt?: string | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const parts = getCountdownPreviewParts(expiryAt, now)
  const units = parts
    ? [
        { label: 'Days', value: parts.days },
        { label: 'Hrs', value: parts.hours },
        { label: 'Min', value: parts.minutes },
        { label: 'Sec', value: parts.seconds },
      ]
    : [
        { label: 'Days', value: 0 },
        { label: 'Hrs', value: 0 },
        { label: 'Min', value: 0 },
        { label: 'Sec', value: 0 },
      ]

  return (
    <div className="flex gap-2">
      {units.map((unit) => (
        <div
          key={unit.label}
          className="min-w-14 rounded-md bg-black/20 px-2 py-2 text-center text-white"
        >
          <div className="text-lg font-semibold">{String(unit.value).padStart(2, '0')}</div>
          <div className="text-[10px] uppercase opacity-80">{unit.label}</div>
        </div>
      ))}
    </div>
  )
}

function ClassicEventCountdownBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openButtonEdit, openPanel, updateBlockData } = useSiteEditorCanvas()
  const d = block.data
  const bg = asString(d.backgroundColor, '#6d1f28')
  const expiryAt = resolveBlockExpiryAt(d)
  const expired = isExpiryPassed(expiryAt)
  return (
    <SectionCard>
      {expired ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Expired — hidden on live site. Update expiry below.
        </div>
      ) : null}
      <div className="space-y-3 rounded-xl p-4 text-white" style={{ backgroundColor: bg }}>
        <EditableText
          className="text-lg font-semibold text-white"
          value={asString(d.title, 'Sale Ends In:')}
          onClick={() =>
            openTextEdit(block.id, 'title', 'Title', asString(d.title, 'Sale Ends In:'))
          }
        />
        <CountdownUnits expiryAt={expiryAt} />
        <div className="inline-flex items-center gap-1 border-[1.5px] border-black px-[18px] py-2.5 text-sm font-medium text-black">
          {asString(d.buttonText, 'Shop Now')}
          <ChevronRightIcon className="size-3.5 text-muted-foreground" />
        </div>
      </div>
      <BlockSettingsRow
        label="Expiry"
        value={formatExpiryAtLabel(expiryAt)}
        actionLabel="Edit expiry"
        onAction={() => openPanel({ kind: 'countdown-expiry', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
      />
      <BlockSettingsRow
        label="Button"
        value={getButtonLinkLabel(d.buttonAction)}
        actionLabel="Link button"
        onAction={() =>
          openButtonEdit(block.id, {
            buttonText: asString(d.buttonText, 'Shop Now'),
            buttonAction: d.buttonAction as ButtonAction,
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
      <BackgroundColorField
        value={bg}
        onChange={(backgroundColor) => updateBlockData(block.id, { backgroundColor })}
      />
    </SectionCard>
  )
}

function ModernEventCountdownBlock({ block }: { block: EditorBlock }) {
  const { openTextEdit, openButtonEdit, openPanel, updateBlockData } = useSiteEditorCanvas()
  const d = block.data
  const bg = asString(d.backgroundColor, '#000000')
  const expiryAt = resolveBlockExpiryAt(d)
  const expired = isExpiryPassed(expiryAt)
  return (
    <SectionCard>
      {expired ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Expired — hidden on live site. Update expiry below.
        </div>
      ) : null}
      <div
        className="grid gap-4 rounded-xl p-4 text-white sm:grid-cols-2"
        style={{ backgroundColor: bg }}
      >
        <div className="space-y-2">
          <EditableText
            className="text-sm text-white/80"
            value={asString(d.subtext, 'Shop before it ends:')}
            onClick={() =>
              openTextEdit(
                block.id,
                'subtext',
                'Subtext',
                asString(d.subtext, 'Shop before it ends:'),
              )
            }
          />
          <EditableText
            className="text-xl font-semibold text-white"
            value={asString(d.title, 'Summer Sale Is On!')}
            onClick={() =>
              openTextEdit(block.id, 'title', 'Title', asString(d.title, 'Summer Sale Is On!'))
            }
          />
          <div className="inline-flex items-center gap-1 border-[1.5px] border-white/90 px-[18px] py-2.5 text-sm font-medium text-white">
            {asString(d.buttonText, 'Shop Now')}
            <ChevronRightIcon className="size-3.5 text-white/70" />
          </div>
        </div>
        <div className="flex items-center justify-center">
          <CountdownUnits expiryAt={expiryAt} />
        </div>
      </div>
      <BlockSettingsRow
        label="Expiry"
        value={formatExpiryAtLabel(expiryAt)}
        actionLabel="Edit expiry"
        onAction={() => openPanel({ kind: 'countdown-expiry', blockId: block.id, contextLabel: blockContextLabel(block.type) })}
      />
      <BlockSettingsRow
        label="Button"
        value={getButtonLinkLabel(d.buttonAction)}
        actionLabel="Link button"
        onAction={() =>
          openButtonEdit(block.id, {
            buttonText: asString(d.buttonText, 'Shop Now'),
            buttonAction: d.buttonAction as ButtonAction,
            contextLabel: blockContextLabel(block.type),
          })
        }
      />
      <BackgroundColorField
        value={bg}
        onChange={(backgroundColor) => updateBlockData(block.id, { backgroundColor })}
      />
    </SectionCard>
  )
}

function TemplateBlock({ block }: { block: EditorBlock }) {
  const title = asString(block.data.title, 'Custom block')
  const description = asString(block.data.description)
  return (
    <SectionCard>
      <p className="text-lg font-semibold">{title}</p>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
    </SectionCard>
  )
}

export function registerAllBlocks() {
  if (getRegisteredBlock('hero') && getRegisteredBlock('template-block')) return

  const entries: Array<[string, typeof HeroBlock]> = [
    ['hero', HeroBlock],
    ['hero-carousal', HeroCarouselBlock],
    ['featured-categories', FeaturedCategoriesBlock],
    ['featured-products', FeaturedProductsBlock],
    ['simple-grid-collage', SimpleGridCollageBlock],
    ['full-width-spotlight', FullWidthSpotlightBlock],
    ['split-spotlight', SplitSpotlightBlock],
    ['side-by-side-spotlight', SideBySideSpotlightBlock],
    ['simple-category-bubbles', SimpleCategoryBubblesBlock],
    ['simple-statement', SimpleStatementBlock],
    ['simple-title-description', SimpleTitleDescriptionBlock],
    ['split-info-section', SplitInfoSectionBlock],
    ['focused-testimonial', FocusedTestimonialBlock],
    ['logo-carousal', LogoCarouselBlock],
    ['faq-section', FaqSectionBlock],
    ['infinite-scrolling-text', InfiniteScrollingTextBlock],
    ['classic-event-countdown', ClassicEventCountdownBlock],
    ['modern-event-countdown', ModernEventCountdownBlock],
    ['template-block', TemplateBlock],
  ]

  for (const [type, component] of entries) {
    registerBlock(type, component, BLOCK_META[type])
  }
}

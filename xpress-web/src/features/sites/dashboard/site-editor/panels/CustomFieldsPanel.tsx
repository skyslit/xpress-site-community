import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon, PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  fetchBlockOverrides,
  fetchCustomBlockFields,
} from '@/features/sites/api/template.api'
import type { CustomOverrideField } from '@/features/sites/api/template.schemas'
import { ColorPicker } from '@/features/sites/dashboard/components/design/ColorPicker'
import { DEFAULT_WHEEL_COLOR, normalizeHex } from '@/features/sites/dashboard/lib/color'
import { useCategoriesByIds } from '../../hooks/useCategories'
import { useCatalogProductsByIds } from '../../hooks/useCollections'
import { InlineReorderControls } from '../components/block-card-controls'
import { EditorOverlayChrome } from '../components/EditorOverlayChrome'
import { BlockMediaPicker } from '../components/editor-hit-targets'
import { createId, useSiteEditor } from '../context/SiteEditorContext'
import {
  applyCustomImage,
  fieldSummary,
  imageValueKey,
  isTextField,
  originalImageValueKey,
  sectionsForScope,
  stringFrom,
} from '../lib/custom-fields'
import { deviceCropType } from '../lib/image-device'
import type { EditorBlock, EditorPanel } from '../lib/types'

type CustomFieldsPanelProps = {
  block: EditorBlock
  panel: Extract<EditorPanel, { kind: 'custom-fields' }>
  values: Record<string, unknown>
  items: Record<string, unknown>[]
  onPatch: (recipe: (values: Record<string, unknown>) => Record<string, unknown>) => void
  onChangeItems: (items: Record<string, unknown>[]) => void
  onOpenItem: (index: number, label: string) => void
  onEditField: (field: CustomOverrideField) => void
  onSave: () => void
  onClose: () => void
  onBack?: () => void
}

function stringField(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

function itemCustomBag(item: Record<string, unknown> | undefined): Record<string, unknown> {
  const bag = item?.customData
  if (!bag || typeof bag !== 'object' || Array.isArray(bag)) return {}
  return bag as Record<string, unknown>
}

function itemLabel(
  item: Record<string, unknown>,
  index: number,
  fields: CustomOverrideField[],
): string {
  const bag = itemCustomBag(item)
  for (const field of fields) {
    if (!isTextField(field.type)) continue
    const text = stringFrom(bag[field.key]).trim()
    if (text) return text
  }
  return `Item ${index + 1}`
}

export function CustomFieldsPanel({
  block,
  panel,
  values,
  items,
  onPatch,
  onChangeItems,
  onOpenItem,
  onEditField,
  onSave,
  onClose,
  onBack,
}: CustomFieldsPanelProps) {
  const { siteId, imageDeviceMode } = useSiteEditor()
  const templateSlug = panel.templateSlug ?? stringField(block.data.templateSlug)
  const blockKey = panel.blockKey ?? stringField(block.data.blockKey)
  const isTemplateBlock = block.type === 'template-block'
  const canFetch = Boolean(siteId) && (!isTemplateBlock || Boolean(templateSlug && blockKey))

  const schema = useQuery({
    queryKey: [
      'site-editor',
      'custom-fields',
      siteId,
      isTemplateBlock ? `${templateSlug}:${blockKey}` : block.type,
    ],
    queryFn: () =>
      isTemplateBlock
        ? fetchCustomBlockFields(siteId, templateSlug!, blockKey!)
        : fetchBlockOverrides(siteId, block.type),
    enabled: canFetch,
  })

  const sections = sectionsForScope(schema.data ?? [], panel.under)
  const itemFields = sectionsForScope(schema.data ?? [], 'items').flatMap((section) => section.fields)
  const showItems = Boolean(panel.manageItems) && panel.under == null && itemFields.length > 0
  const loading = canFetch && schema.isPending
  const error = schema.error instanceof Error ? schema.error.message : null

  const moveItem = (index: number, direction: 'up' | 'down') => {
    const to = direction === 'up' ? index - 1 : index + 1
    if (to < 0 || to >= items.length) return
    const next = [...items]
    ;[next[index], next[to]] = [next[to], next[index]]
    onChangeItems(next)
  }

  return (
    <EditorOverlayChrome
      title="More settings"
      contextLabel={panel.contextLabel}
      onClose={onClose}
      onBack={onBack}
      onSave={loading || error ? undefined : onSave}
    >
      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
      ) : !canFetch ? (
        <p className="text-sm text-muted-foreground">This custom block is missing its template.</p>
      ) : error ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button type="button" variant="outline" onClick={() => void schema.refetch()}>
            Try again
          </Button>
        </div>
      ) : sections.length === 0 && !showItems ? (
        <p className="text-sm text-muted-foreground">This block has no custom fields.</p>
      ) : (
        <div className="space-y-6">
          {sections.map((section) => (
            <section key={section.slug} className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {section.name}
              </h3>
              <div className="space-y-2">
                {section.fields.map((field) => (
                  <CustomFieldRow
                    key={`${section.slug}:${field.key}:${field.under ?? ''}`}
                    field={field}
                    values={values}
                    siteId={siteId}
                    imageDeviceMode={imageDeviceMode}
                    onPatch={onPatch}
                    onEdit={() => onEditField(field)}
                  />
                ))}
              </div>
            </section>
          ))}
          {showItems ? (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Items
              </h3>
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No items yet.</p>
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                  {items.map((item, index) => {
                    const label = itemLabel(item, index, itemFields)
                    return (
                      <div key={String(item.id ?? index)} className="flex items-center gap-1 px-2 py-1.5">
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted/60"
                          onClick={() => onOpenItem(index, label)}
                        >
                          <span className="truncate">{label}</span>
                          <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                        <InlineReorderControls
                          index={index}
                          total={items.length}
                          onMove={(direction) => moveItem(index, direction)}
                          onRemove={() => onChangeItems(items.filter((_, entryIndex) => entryIndex !== index))}
                        />
                      </div>
                    )
                  })}
                </div>
              )}
              <Button
                type="button"
                variant="outline"
                className="w-full border-dashed"
                onClick={() =>
                  onChangeItems([...items, { id: createId('item'), customData: {} }])
                }
              >
                <PlusIcon className="size-4" />
                Add item
              </Button>
            </section>
          ) : null}
        </div>
      )}
    </EditorOverlayChrome>
  )
}

function CustomFieldRow({
  field,
  values,
  siteId,
  imageDeviceMode,
  onPatch,
  onEdit,
}: {
  field: CustomOverrideField
  values: Record<string, unknown>
  siteId: string
  imageDeviceMode: 'desktop' | 'tab' | 'mobile'
  onPatch: CustomFieldsPanelProps['onPatch']
  onEdit: () => void
}) {
  const summary = fieldSummary(field, values, imageDeviceMode)

  if (field.type === 'image') {
    const imageId = values[imageValueKey(field.key, imageDeviceMode)]
    const originalId = values[originalImageValueKey(field.key, imageDeviceMode)]
    return (
      <div className="space-y-2 rounded-lg border border-border p-3">
        <div>
          <p className="text-sm font-medium">{field.label}</p>
          <p className="text-xs text-muted-foreground">{summary}</p>
        </div>
        <BlockMediaPicker
          siteId={siteId}
          label={field.label}
          cropType={deviceCropType(imageDeviceMode)}
          imageId={typeof imageId === 'string' ? imageId : null}
          originalImageId={typeof originalId === 'string' ? originalId : null}
          onChange={(value) =>
            onPatch((current) => applyCustomImage(current, field.key, imageDeviceMode, value))
          }
        />
      </div>
    )
  }

  if (field.type === 'color') {
    const stored = stringFrom(values[field.key])
    const isDefault = !stored || stored === 'default'
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-medium">{field.label}</p>
          <p className="truncate text-xs text-muted-foreground">{summary}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isDefault ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onPatch((current) => ({ ...current, [field.key]: 'default' }))}
            >
              Default
            </Button>
          )}
          <ColorPicker
            variant="inline"
            title={field.label}
            aria-label={field.label}
            value={normalizeHex(stored) ?? DEFAULT_WHEEL_COLOR}
            onChange={(next) => onPatch((current) => ({ ...current, [field.key]: next.hex }))}
          />
        </div>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onEdit}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-left hover:bg-muted/40"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium">{field.label}</span>
        <span className="block truncate text-xs text-muted-foreground">{summary}</span>
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </button>
  )
}

export function CustomCollectionPanel({
  label,
  collection,
  max,
  ids,
  onChange,
  onAdd,
  onClose,
  onBack,
}: {
  label: string
  collection: 'products' | 'categories'
  max: number
  ids: string[]
  onChange: (ids: string[]) => void
  onAdd: () => void
  onClose: () => void
  onBack?: () => void
}) {
  const { siteId } = useSiteEditor()
  const products = useCatalogProductsByIds(siteId, ids, collection === 'products' && ids.length > 0)
  const categories = useCategoriesByIds(siteId, ids, collection === 'categories' && ids.length > 0)
  const names = new Map<string, string>()
  if (collection === 'products') {
    for (const product of products.data ?? []) names.set(product._id, product.name || 'Product')
  } else {
    for (const category of categories.data ?? []) names.set(category._id, category.title || 'Category')
  }
  const noun = collection === 'products' ? 'product' : 'category'
  const atLimit = ids.length >= max

  const move = (index: number, direction: 'up' | 'down') => {
    const to = direction === 'up' ? index - 1 : index + 1
    if (to < 0 || to >= ids.length) return
    const next = [...ids]
    ;[next[index], next[to]] = [next[to], next[index]]
    onChange(next)
  }

  return (
    <EditorOverlayChrome title={label} onClose={onClose} onBack={onBack}>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {ids.length} of {max} {collection}
        </p>
        {ids.length === 0 ? (
          <p className="rounded-lg border border-border px-3 py-6 text-center text-sm text-muted-foreground">
            No {collection} yet.
          </p>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {ids.map((id, index) => (
              <div key={id} className="flex items-center gap-2 px-2 py-1.5">
                <InlineReorderControls
                  index={index}
                  total={ids.length}
                  onMove={(direction) => move(index, direction)}
                  onRemove={() => onChange(ids.filter((entry) => entry !== id))}
                />
                <span className="min-w-0 flex-1 truncate text-sm">{names.get(id) || noun}</span>
              </div>
            ))}
          </div>
        )}
        <Button type="button" variant="outline" className="w-full border-dashed" disabled={atLimit} onClick={onAdd}>
          <PlusIcon className="size-4" />
          Add {noun}
        </Button>
      </div>
    </EditorOverlayChrome>
  )
}

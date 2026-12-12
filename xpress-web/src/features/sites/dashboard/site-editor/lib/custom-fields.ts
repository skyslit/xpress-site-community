import type { CustomOverrideField, CustomTemplateSection } from '@/features/sites/api/template.schemas'
import { getButtonLinkLabel } from './button-action'
import {
  BUTTON_STYLE_FIELD_KEYS,
  type ButtonStyleTemplatePayload,
} from './button-style-template'
import { formatExpiryAtLabel } from './countdown-expiry-utils'
import type { ImageDeviceMode } from './image-device'
import type { ButtonAction, EditorBlock, EditorPanel } from './types'

export const MAX_COLLECTION_LIMIT = 40

const TEXT_TYPES = new Set<CustomOverrideField['type']>(['title', 'subtitle', 'paragraph'])

export function isTextField(type: CustomOverrideField['type']): boolean {
  return TEXT_TYPES.has(type)
}

export function fieldLimit(field: { limit?: number }): number {
  if (typeof field.limit === 'number' && Number.isInteger(field.limit) && field.limit >= 1) {
    return Math.min(field.limit, MAX_COLLECTION_LIMIT)
  }
  return MAX_COLLECTION_LIMIT
}

export function idList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((id): id is string => typeof id === 'string' && id.length > 0)
}

export function sectionsForScope(
  sections: CustomTemplateSection[],
  under?: string,
): CustomTemplateSection[] {
  return sections
    .map((section) => ({
      ...section,
      fields: section.fields.filter((field) => (under ? field.under === under : !field.under)),
    }))
    .filter((section) => section.fields.length > 0)
}

export function imageValueKey(fieldKey: string, mode: ImageDeviceMode): string {
  if (mode === 'tab') return `${fieldKey}_tab`
  if (mode === 'mobile') return `${fieldKey}_mobile`
  return fieldKey
}

export function originalImageValueKey(fieldKey: string, mode: ImageDeviceMode): string {
  if (mode === 'tab') return `${fieldKey}_original_tab`
  if (mode === 'mobile') return `${fieldKey}_original_mobile`
  return `${fieldKey}_original`
}

export function stringFrom(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export function fieldSummary(
  field: CustomOverrideField,
  values: Record<string, unknown>,
  imageDeviceMode: ImageDeviceMode,
): string {
  if (isTextField(field.type)) {
    return stringFrom(values[field.key]).trim() || 'Empty'
  }
  if (field.type === 'button') {
    const text = stringFrom(values[`${field.key}_text`]).trim() || 'Button'
    return `${text} · ${getButtonLinkLabel(values[`${field.key}_action`])}`
  }
  if (field.type === 'image') {
    const modeLabel =
      imageDeviceMode === 'tab' ? 'Tablet' : imageDeviceMode === 'mobile' ? 'Mobile' : 'Desktop'
        const imageId = stringFrom(values[imageValueKey(field.key, imageDeviceMode)])
    return imageId ? `${modeLabel} image set` : `No ${modeLabel.toLowerCase()} image`
  }
  if (field.type === 'color') {
        const color = stringFrom(values[field.key])
    return !color || color === 'default' ? 'Default' : color
  }
  if (field.type === 'date') {
        const raw = stringFrom(values[field.key])
    return raw ? formatExpiryAtLabel(raw) : 'Not set'
  }
  if (field.type === 'products' || field.type === 'categories') {
    const count = idList(values[field.key]).length
    const noun = field.type === 'products' ? 'products' : 'categories'
    return `${count} of ${fieldLimit(field)} ${noun}`
  }
  return ''
}

export function buttonStyleBag(fieldKey: string, values: Record<string, unknown>) {
  return {
    [BUTTON_STYLE_FIELD_KEYS.shape]: values[`${fieldKey}_shape`],
    [BUTTON_STYLE_FIELD_KEYS.fontColor]: values[`${fieldKey}_fontColor`],
    [BUTTON_STYLE_FIELD_KEYS.border]: values[`${fieldKey}_border`],
    [BUTTON_STYLE_FIELD_KEYS.borderColor]: values[`${fieldKey}_borderColor`],
  }
}

export function applyCustomButton(
  values: Record<string, unknown>,
  fieldKey: string,
  text: string,
  action: ButtonAction,
  style: ButtonStyleTemplatePayload,
  setTemplatedValue: (current: unknown, next: string | undefined) => unknown,
): Record<string, unknown> {
  const next: Record<string, unknown> = {
    ...values,
    [`${fieldKey}_text`]: text,
    [`${fieldKey}_action`]: action,
  }
  const pairs: Array<[string, string | undefined]> = [
    [`${fieldKey}_shape`, style.shape],
    [`${fieldKey}_fontColor`, style.fontColor],
    [`${fieldKey}_border`, style.border],
    [`${fieldKey}_borderColor`, style.borderColor],
  ]
  for (const [key, val] of pairs) {
    const written = setTemplatedValue(values[key], val)
    if (written === undefined) delete next[key]
    else next[key] = written
  }
  return next
}

export function applyCustomImage(
  values: Record<string, unknown>,
  fieldKey: string,
  mode: ImageDeviceMode,
  value: { imageId: string; originalImageId: string } | null,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...values }
  const imageKey = imageValueKey(fieldKey, mode)
  const originalKey = originalImageValueKey(fieldKey, mode)
  if (!value) {
    next[imageKey] = null
    next[originalKey] = null
    return next
  }
  next[imageKey] = value.imageId
  next[originalKey] = value.originalImageId
  return next
}

/** Keep the previous order, append newly selected ids, and stop adding past the limit. */
export function mergeIds(previous: string[], next: string[], limit: number): string[] {
  const nextSet = new Set(next)
  const kept = previous.filter((id) => nextSet.has(id))
  const keptSet = new Set(kept)
  const room = Math.max(limit - kept.length, 0)
  const added = next.filter((id) => !keptSet.has(id)).slice(0, room)
  return [...kept, ...added]
}

export function customDraftKey(
  panel: {
    blockId: string
    under?: string
    itemIndex?: number
    templateSlug?: string
    blockKey?: string
  },
  item?: Record<string, unknown>,
): string {
  const itemPart =
    panel.under != null && panel.itemIndex != null
      ? item && typeof item.id === 'string' && item.id
        ? item.id
        : String(panel.itemIndex)
      : ''
  return [
    panel.blockId,
    panel.under ?? '',
    itemPart,
    panel.templateSlug ?? '',
    panel.blockKey ?? '',
  ].join('|')
}

export function customListForPanel(
  block: { id: string; data: Record<string, unknown> },
  panel: { under?: string; itemIndex?: number },
  slidesDraft: { blockId: string; listKey: string; items: Record<string, unknown>[] } | null,
): Record<string, unknown>[] | null {
  if (panel.under == null || panel.itemIndex == null) return null
  if (slidesDraft && slidesDraft.blockId === block.id && slidesDraft.listKey === panel.under) {
    return slidesDraft.items
  }
  const list = block.data[panel.under]
  return Array.isArray(list) ? (list as Record<string, unknown>[]) : []
}

function copyBag(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return { ...(value as Record<string, unknown>) }
}

export function readCustomBag(
  block: { data: Record<string, unknown> },
  panel: { under?: string; itemIndex?: number },
  list: Record<string, unknown>[] | null,
): Record<string, unknown> {
  if (panel.under != null && panel.itemIndex != null) {
    return copyBag(list?.[panel.itemIndex]?.customData)
  }
  return copyBag(block.data.customData)
}

export function clearNestedItemDrafts(
  drafts: Record<string, Record<string, unknown>>,
  blockId: string,
): Record<string, Record<string, unknown>> {
  const prefix = `${blockId}|`
  let changed = false
  const next = { ...drafts }
  for (const key of Object.keys(next)) {
    if (!key.startsWith(prefix)) continue
    const under = key.slice(prefix.length).split('|')[0]
    if (!under) continue
    delete next[key]
    changed = true
  }
  return changed ? next : drafts
}

export function blockMoreSettingsPanel(block: EditorBlock, contextLabel?: string): EditorPanel {
  const templateBlock = block.type === 'template-block'
  return {
    kind: 'custom-fields',
    blockId: block.id,
    contextLabel,
    templateSlug:
      templateBlock && typeof block.data.templateSlug === 'string'
        ? block.data.templateSlug
        : undefined,
    blockKey:
      templateBlock && typeof block.data.blockKey === 'string' ? block.data.blockKey : undefined,
    manageItems: templateBlock,
  }
}

export function templateBlockTitle(block: EditorBlock): string | undefined {
  return block.type === 'template-block' && typeof block.data.title === 'string'
    ? block.data.title
    : undefined
}

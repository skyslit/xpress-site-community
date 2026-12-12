import type { LinkedMapping, LinkedOption } from '@/features/sites/api/products.schemas'

export function formatMappingLabel(
  mapping: LinkedMapping,
  optionOrder: string[],
): string {
  const match = mapping.match ?? {}
  return optionOrder.map((key) => match[key] ?? '').filter(Boolean).join(', ')
}

export function isMappingLinked(mapping: LinkedMapping): boolean {
  return Boolean(mapping.productId || mapping.slug)
}

export function mappingSelectionKey(mapping: LinkedMapping): string {
  return JSON.stringify(mapping.match ?? {})
}

export function hasAttachedProducts(mappings: LinkedMapping[] = []): boolean {
  return mappings.some(isMappingLinked)
}

export function getOptionKeys(options: LinkedOption[]): string[] {
  return options.map(
    (option) => option.optionId ?? ((option.label || '').trim() || 'Option'),
  )
}

export function getVariantAxisLabel(option: LinkedOption): string {
  return (option.label ?? '').trim() || 'Variant'
}

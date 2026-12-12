export function createTemplatedAccessors(templateId: string) {
  const id = templateId || 'default'

  const getTemplatedValue = (dataObj: unknown): string | undefined => {
    if (dataObj == null) return undefined
    if (typeof dataObj === 'string') return dataObj
    if (typeof dataObj === 'object' && !Array.isArray(dataObj)) {
      const raw = (dataObj as Record<string, unknown>)[id]
      return typeof raw === 'string' ? raw : undefined
    }
    return undefined
  }

  const setTemplatedValue = (dataObj: unknown, newValue: string | undefined) => {
    if (newValue == null || newValue === '' || newValue === 'default') {
      if (dataObj && typeof dataObj === 'object' && !Array.isArray(dataObj)) {
        const next = { ...(dataObj as Record<string, unknown>) }
        delete next[id]
        return Object.keys(next).length > 0 ? next : undefined
      }
      return undefined
    }
    const base =
      typeof dataObj === 'object' && dataObj && !Array.isArray(dataObj)
        ? (dataObj as Record<string, unknown>)
        : {}
    return { ...base, [id]: newValue }
  }

  return { getTemplatedValue, setTemplatedValue }
}

export type TextStyleValues = {
  fontColor: string
  dropShadow: string
}

/** Read style initials from a data bag for a simple field name (e.g. headline). */
export function getTextStyleInitials(
  data: Record<string, unknown> | undefined,
  field: string,
  getTemplatedValue: (dataObj: unknown) => string | undefined,
): TextStyleValues {
  return {
    fontColor: getTemplatedValue(data?.[`${field}_fontColor`]) || 'default',
    dropShadow: getTemplatedValue(data?.[`${field}_dropShadow`]) || 'default',
  }
}

export function applyTextStyleToData(
  data: Record<string, unknown>,
  field: string,
  value: string,
  style: { fontColor?: string; dropShadow?: string },
  setTemplatedValue: (dataObj: unknown, newValue: string | undefined) => unknown,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...data, [field]: value }
  const pairs: Array<[string, string | undefined]> = [
    [`${field}_fontColor`, style.fontColor === 'default' ? undefined : style.fontColor],
    [`${field}_dropShadow`, style.dropShadow === 'default' ? undefined : style.dropShadow],
  ]

  for (const [key, val] of pairs) {
    const written = setTemplatedValue(data[key], val)
    if (written === undefined) delete next[key]
    else next[key] = written
  }

  return next
}

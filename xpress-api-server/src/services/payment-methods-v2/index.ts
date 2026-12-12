import { getDb } from '../../db'

const COLLECTION = 'payment_methods'
const DEFAULT_ICON = 'card-outline'

export type SupportedPayment = {
  id: string
  label: string
  description: string
}

export type PaymentMethodCatalogItem = {
  id: string
  name: string
  label: string
  description: string
  icon: string
  features: string[]
  supportedPayments: SupportedPayment[]
}

function readSupportedPayments(value: unknown): SupportedPayment[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const cards: SupportedPayment[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id.trim() : ''
    const label = typeof record.label === 'string' ? record.label.trim() : ''
    if (!id || !label || seen.has(id)) continue
    seen.add(id)
    const description = typeof record.description === 'string' ? record.description.trim() : ''
    cards.push({ id, label, description })
  }
  return cards
}

function readFeatures(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

function normalizeCountryCodes(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().toUpperCase())
    .filter((code) => code.length > 0)
}

function isPaymentMethodAvailableForCountry(
  countryCode: string,
  includedCountries: unknown,
  excludedCountries: unknown,
): boolean {
  const country = countryCode.trim().toUpperCase()
  const excluded = normalizeCountryCodes(excludedCountries)
  if (excluded.includes(country)) return false
  return normalizeCountryCodes(includedCountries).includes(country)
}

export function readCatalogItem(doc: object): PaymentMethodCatalogItem | null {
  const record = doc as Record<string, unknown>
  const id = typeof record.id === 'string' ? record.id.trim() : ''
  const name = typeof record.name === 'string' ? record.name.trim() : ''
  if (!id || !name) return null

  const description = typeof record.description === 'string' ? record.description.trim() : ''
  const label = typeof record.label === 'string' ? record.label.trim() : ''
  const icon = typeof record.icon === 'string' && record.icon.trim() ? record.icon.trim() : DEFAULT_ICON
  return {
    id,
    name,
    label,
    description,
    icon,
    features: readFeatures(record.features),
    supportedPayments: readSupportedPayments(record.supportedPayments),
  }
}

export async function listPaymentMethodCatalog(
  countryCode: string,
): Promise<PaymentMethodCatalogItem[]> {
  const docs = await getDb()
    .collection(COLLECTION)
    .find(
      {},
      {
        projection: {
          id: 1,
          name: 1,
          label: 1,
          description: 1,
          icon: 1,
          features: 1,
          supportedPayments: 1,
          includedCountries: 1,
          excludedCountries: 1,
        },
      },
    )
    .toArray()

  return docs
    .flatMap((doc) => {
      const record = doc as Record<string, unknown>
      if (
        !isPaymentMethodAvailableForCountry(
          countryCode,
          record.includedCountries,
          record.excludedCountries,
        )
      ) {
        return []
      }
      const item = readCatalogItem(doc)
      return item ? [item] : []
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export async function loadCatalogSnapshots(
  ids: string[],
): Promise<Map<string, PaymentMethodCatalogItem>> {
  const wanted = [...new Set(ids.map((id) => id.trim()).filter((id) => id && id !== 'cod' && id !== 'upi'))]
  const snapshots = new Map<string, PaymentMethodCatalogItem>()
  if (wanted.length === 0) return snapshots

  const docs = await getDb()
    .collection(COLLECTION)
    .find(
      { id: { $in: wanted } },
      { projection: { id: 1, name: 1, label: 1, description: 1, icon: 1, features: 1, supportedPayments: 1 } },
    )
    .toArray()

  for (const doc of docs) {
    const item = readCatalogItem(doc)
    if (item) snapshots.set(item.id, item)
  }
  return snapshots
}

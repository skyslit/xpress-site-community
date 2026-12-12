import { getDb } from '../../db'

const COLLECTION = 'shipment_providers'

export type ShipmentProviderCatalogItem = {
  id: string
  name: string
  label: string
  description: string
  logoUrl: string
}

export function readShipmentProvider(doc: object): ShipmentProviderCatalogItem | null {
  const record = doc as Record<string, unknown>
  const id = typeof record.id === 'string' ? record.id.trim() : ''
  const name = typeof record.name === 'string' ? record.name.trim() : ''
  if (!id || !name) return null
  return {
    id,
    name,
    label: typeof record.label === 'string' ? record.label.trim() : '',
    description: typeof record.description === 'string' ? record.description.trim() : '',
    logoUrl: typeof record.logoUrl === 'string' ? record.logoUrl.trim() : '',
  }
}

export async function listShipmentProviders(): Promise<ShipmentProviderCatalogItem[]> {
  const docs = await getDb()
    .collection(COLLECTION)
    .find({}, { projection: { id: 1, name: 1, label: 1, description: 1, logoUrl: 1 } })
    .toArray()

  return docs
    .map((doc) => readShipmentProvider(doc))
    .filter((item): item is ShipmentProviderCatalogItem => item !== null)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

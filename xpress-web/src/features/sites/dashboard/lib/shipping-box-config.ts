export const VOLUMETRIC_DIVISOR = 5000

export type PredefinedShippingBox = {
  id: string
  name: string
  lengthCm: number
  breadthCm: number
  heightCm: number
}

export type SelectedShippingBox = {
  key: string
  name: string
  lengthCm: number
  breadthCm: number
  heightCm: number
  volumetricWeightKg: number
  source: 'predefined' | 'saved'
}

export const PREDEFINED_SHIPPING_BOXES: PredefinedShippingBox[] = [
  { id: 'small', name: 'Small', lengthCm: 20, breadthCm: 15, heightCm: 10 },
  { id: 'medium', name: 'Medium', lengthCm: 30, breadthCm: 25, heightCm: 15 },
  { id: 'large', name: 'Large', lengthCm: 45, breadthCm: 35, heightCm: 25 },
]

export function calculateVolumetricWeightKg(
  lengthCm: number,
  breadthCm: number,
  heightCm: number,
): number {
  return (lengthCm * breadthCm * heightCm) / VOLUMETRIC_DIVISOR
}

export function formatBoxDimensions(lengthCm: number, breadthCm: number, heightCm: number): string {
  return `${lengthCm} × ${breadthCm} × ${heightCm} cm`
}

export function predefinedBoxToSelection(box: PredefinedShippingBox): SelectedShippingBox {
  return {
    key: box.id,
    name: box.name,
    lengthCm: box.lengthCm,
    breadthCm: box.breadthCm,
    heightCm: box.heightCm,
    volumetricWeightKg: calculateVolumetricWeightKg(box.lengthCm, box.breadthCm, box.heightCm),
    source: 'predefined',
  }
}

export function savedBoxToSelection(box: {
  _id: string
  name?: string
  lengthCm: number
  breadthCm: number
  heightCm: number
}): SelectedShippingBox {
  const name = box.name?.trim() || 'Custom box'
  return {
    key: box._id,
    name,
    lengthCm: box.lengthCm,
    breadthCm: box.breadthCm,
    heightCm: box.heightCm,
    volumetricWeightKg: calculateVolumetricWeightKg(box.lengthCm, box.breadthCm, box.heightCm),
    source: 'saved',
  }
}

export function getChargeableWeightKg(actualWeightKg: number, volumetricWeightKg: number): number {
  return Math.max(actualWeightKg, volumetricWeightKg)
}

export function formatChargeableWeightForApi(kg: number): string {
  const rounded = Math.round(kg * 1000) / 1000
  return String(rounded)
}

export function formatSelectedBoxLabel(box: SelectedShippingBox): string {
  return `${box.name} · ${formatBoxDimensions(box.lengthCm, box.breadthCm, box.heightCm)}`
}

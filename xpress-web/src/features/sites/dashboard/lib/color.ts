export type ColorValue = {
  hex: string
  name: string
}

/** Used when the colour wheel needs a valid hex (e.g. invalid/empty draft). */
export const DEFAULT_WHEEL_COLOR = '#0A85A2'

/** Shared suggested palette (aligned with Expo font-color-picker). */
export const SUGGESTED_COLORS: ColorValue[] = [
  { hex: '#E05656', name: 'Red Orange' },
  { hex: '#FA7E47', name: 'Orange' },
  { hex: '#FFD41D', name: 'Yellow' },
  { hex: '#80B901', name: 'Lime Green' },
  { hex: '#0D7411', name: 'Forest Green' },
  { hex: '#1D8B6A', name: 'Dark Teal' },
  { hex: '#0A85A2', name: 'Deep Blue' },
  { hex: '#179AE0', name: 'Light Blue' },
  { hex: '#2969F8', name: 'Royal Blue' },
  { hex: '#6A38DB', name: 'Purple' },
  { hex: '#DB38C8', name: 'Magenta' },
  { hex: '#DB388A', name: 'Hot Pink' },
  { hex: '#000000', name: 'Black' },
  { hex: '#FFFFFF', name: 'White' },
]

const expandShortHex = (hex: string) =>
  hex
    .split('')
    .map((char) => `${char}${char}`)
    .join('')

/** Normalize `#RGB` / `#RRGGBB` (optional `#`) to uppercase `#RRGGBB`. */
export const normalizeHex = (value: string): string | null => {
  const cleaned = value.trim().replace(/^#/, '').toUpperCase()
  if (/^[0-9A-F]{6}$/.test(cleaned)) return `#${cleaned}`
  if (/^[0-9A-F]{3}$/.test(cleaned)) return `#${expandShortHex(cleaned)}`
  return null
}

export const colorNameFromHex = (hex: string, fallback = 'Custom') => {
  const normalized = normalizeHex(hex)
  if (!normalized) return fallback
  return SUGGESTED_COLORS.find((color) => color.hex === normalized)?.name ?? fallback
}

const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
  const normalized = normalizeHex(hex)
  if (!normalized) return null
  const h = normalized.slice(1)
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  }
}

const srgbToLinear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

/** WCAG relative-luminance foreground for a hex background. */
export const pickForegroundForBg = (hex: string): string => {
  const rgb = hexToRgb(hex)
  if (!rgb) return '#ffffff'
  const L =
    0.2126 * srgbToLinear(rgb.r) +
    0.7152 * srgbToLinear(rgb.g) +
    0.0722 * srgbToLinear(rgb.b)
  return L < 0.5 ? '#ffffff' : '#111111'
}

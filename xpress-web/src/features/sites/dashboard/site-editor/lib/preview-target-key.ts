export const PREVIEW_TARGET_KEY_LENGTH = 6
export const PREVIEW_TARGET_KEY_CHARSET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

export function normalizePreviewTargetKey(value: string): string {
  return value.trim().toUpperCase()
}

export function filterPreviewTargetKeyInput(value: string): string {
  return normalizePreviewTargetKey(value)
    .split('')
    .filter((character) => PREVIEW_TARGET_KEY_CHARSET.includes(character))
    .slice(0, PREVIEW_TARGET_KEY_LENGTH)
    .join('')
}

export type SlideAlignmentOption = 'default' | 'left' | 'center' | 'right'

export const SLIDE_ALIGNMENT_OPTIONS: { value: SlideAlignmentOption; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
]

export function getSlideAlignmentInitial(
  alignment: unknown,
  getTemplatedValue: (dataObj: unknown) => string | undefined,
): SlideAlignmentOption {
  const raw = getTemplatedValue(alignment)
  return SLIDE_ALIGNMENT_OPTIONS.find((o) => o.value === raw)?.value ?? 'default'
}

export function applySlideAlignment(
  slide: Record<string, unknown>,
  alignment: SlideAlignmentOption,
  setTemplatedValue: (dataObj: unknown, newValue: string | undefined) => unknown,
): Record<string, unknown> {
  const next = { ...slide }
  const written = setTemplatedValue(slide.alignment, alignment)
  if (written === undefined) delete next.alignment
  else next.alignment = written
  return next
}

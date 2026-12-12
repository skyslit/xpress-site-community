const MIN_RATING = 0.5
const MAX_RATING = 5
const RATING_STEP = 0.5

export function normalizeTestimonialRating(value: unknown): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? MAX_RATING))
  if (Number.isNaN(parsed)) return MAX_RATING
  const stepped = Math.round(parsed / RATING_STEP) * RATING_STEP
  return Math.min(MAX_RATING, Math.max(MIN_RATING, stepped))
}

export function formatTestimonialRating(value: unknown): string {
  const rating = normalizeTestimonialRating(value)
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1)
}

export function stepTestimonialRating(value: unknown, delta: number): number {
  return normalizeTestimonialRating(normalizeTestimonialRating(value) + delta)
}

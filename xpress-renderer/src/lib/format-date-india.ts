/** Order/customer-facing datetime in IST (matches existing email copy). */
export function formatDateIndia(
  date: Date | string | number | null | undefined,
  fallback = 'Pending',
): string {
  if (date == null || date === '') return fallback
  const value = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(value.getTime())) return fallback
  return new Intl.DateTimeFormat('en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(value)
}

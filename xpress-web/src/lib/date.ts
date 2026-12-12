import {
  addDays,
  differenceInDays,
  differenceInHours,
  differenceInMinutes,
  format,
  getHours,
  isToday,
  isValid,
  parseISO,
  set,
} from 'date-fns'
import { enIN } from 'date-fns/locale'

const locale = enIN

/** e.g. "Today, 3:45 pm" or "Jan 15, 3:45 pm" */
export const formatOrderDateTime = (isoDate: string): string => {
  const date = parseISO(isoDate)

  if (isToday(date)) {
    return `Today, ${format(date, 'h:mm a', { locale })}`
  }

  return format(date, 'MMM d, h:mm a', { locale })
}

/** Compact relative time: "Just now" / "5m ago" / "2h ago" / "3d ago" / "Jan 15" */
export const formatRelativeTime = (isoDate?: string | null): string => {
  if (!isoDate) return ''

  const date = parseISO(isoDate)
  if (!isValid(date)) return ''

  const minutes = differenceInMinutes(new Date(), date)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`

  const hours = differenceInHours(new Date(), date)
  if (hours < 24) return `${hours}h ago`

  const days = differenceInDays(new Date(), date)
  if (days < 7) return `${days}d ago`

  return format(date, 'MMM d', { locale })
}

/**
 * Format the UTC calendar date of an ISO timestamp (avoids local TZ day-shift).
 * Default pattern matches coupon UI: "15/01/2026".
 */
export const formatUtcDate = (isoDate: string, pattern = 'dd/MM/yyyy'): string => {
  const date = parseISO(isoDate)
  return format(
    new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    pattern,
    { locale },
  )
}

/** Value for `<input type="date" />` from an ISO timestamp (UTC Y-M-D). */
export const toDateInputValue = (isoDate: string | null | undefined): string => {
  if (!isoDate) return ''
  return formatUtcDate(isoDate, 'yyyy-MM-dd')
}

/** End of the selected calendar day in UTC, as ISO (matches store coupon expiry). */
export const endOfUtcDayIso = (dateInput: string): string =>
  parseISO(`${dateInput}T23:59:59.999Z`).toISOString()

/** Local wall-clock with numeric offset, e.g. `2026-01-15T23:59:59+05:30`. */
export const formatLocalOffsetDateTime = (date: Date): string =>
  format(date, "yyyy-MM-dd'T'HH:mm:ssxxx")

/** e.g. `15 Jan 2026, 11:59 pm` */
export const formatDateTimeLabel = (date: Date): string =>
  format(date, 'dd MMM yyyy, h:mm a', { locale })

/** Value for `<input type="datetime-local" />`. */
export const toDatetimeLocalInputValue = (date: Date): string =>
  format(date, "yyyy-MM-dd'T'HH:mm")

/** End of day (+ optional days) in local time, second=59. */
export const endOfLocalDay = (from: Date = new Date(), daysAhead = 0): Date =>
  set(addDays(from, daysAhead), {
    hours: 23,
    minutes: 59,
    seconds: 59,
    milliseconds: 0,
  })

/** Local Date from `<input type="time" />` value on today's calendar date. */
export const dateFromTimeInput = (hhmm: string, base: Date = new Date()): Date | null => {
  const [hStr, mStr] = hhmm.split(':')
  const hours = Number(hStr)
  const minutes = Number(mStr)
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return set(base, { hours, minutes, seconds: 0, milliseconds: 0 })
}

/** e.g. "4:00 pm" */
export const formatTimeLabel = (isoDate: string): string => {
  const date = parseISO(isoDate)
  if (!isValid(date)) return isoDate
  return format(date, 'h:mm a', { locale })
}

export const getGreeting = (): string => {
  const hour = getHours(new Date())
  if (hour < 12) return 'Good Morning ☀️'
  if (hour < 17) return 'Good Afternoon 🌤️'
  return 'Good Evening 🌙'
}

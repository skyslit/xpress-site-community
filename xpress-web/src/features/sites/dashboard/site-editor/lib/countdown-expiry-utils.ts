import { differenceInSeconds, isValid, parseISO, set } from 'date-fns'
import {
  endOfLocalDay,
  formatDateTimeLabel,
  formatLocalOffsetDateTime,
  toDatetimeLocalInputValue,
} from '@/lib/date'

/** Keep wall-clock fields from an offset string like `YYYY-MM-DDTHH:mm:ss±HH:mm`. */
function parseZoneWallClock(expiryAt: string): {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
} | null {
  const match = expiryAt
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/)
  if (!match) return null
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? 59),
  }
}

function buildExpiryAt(date: Date, hour: number, minute: number): string {
  const next = set(date, {
    hours: Math.min(23, Math.max(0, hour)),
    minutes: Math.min(59, Math.max(0, minute)),
    seconds: 59,
    milliseconds: 0,
  })
  return formatLocalOffsetDateTime(next)
}

function parseExpiryAtParts(expiryAt?: string | null): {
  date: Date
  hour: number
  minute: number
} {
  const wall = expiryAt ? parseZoneWallClock(expiryAt) : null
  if (wall) {
    return {
      date: new Date(wall.year, wall.month - 1, wall.day),
      hour: wall.hour,
      minute: wall.minute,
    }
  }

  const fallback = endOfLocalDay(new Date(), 30)
  return { date: fallback, hour: 23, minute: 59 }
}

export function getDefaultExpiryAt(): string {
  return formatLocalOffsetDateTime(endOfLocalDay(new Date(), 30))
}

export function resolveBlockExpiryAt(blockData: Record<string, unknown>): string {
  const expiryAt = blockData.expiryAt
  return typeof expiryAt === 'string' && expiryAt ? expiryAt : getDefaultExpiryAt()
}

export function isExpiryPassed(expiryAt?: string | null, nowMs: number = Date.now()): boolean {
  if (!expiryAt) return false
  const parsed = parseISO(expiryAt)
  if (!isValid(parsed)) return false
  return nowMs > parsed.getTime()
}

export function getCountdownPreviewParts(
  expiryAt?: string | null,
  nowMs: number = Date.now(),
): { days: number; hours: number; minutes: number; seconds: number } | null {
  if (!expiryAt) return null
  const parsed = parseISO(expiryAt)
  if (!isValid(parsed)) return null

  const totalSeconds = differenceInSeconds(parsed, new Date(nowMs))
  if (totalSeconds <= 0) return null

  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  return { days, hours, minutes, seconds }
}

export function formatExpiryAtLabel(expiryAt?: string | null): string {
  if (!expiryAt) return 'Not set'
  const wall = parseZoneWallClock(expiryAt)
  if (wall) {
    return formatDateTimeLabel(
      new Date(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second),
    )
  }

  const parsed = parseISO(expiryAt)
  if (!isValid(parsed)) return 'Not set'
  return formatDateTimeLabel(parsed)
}

export function toDatetimeLocalValue(expiryAt?: string | null): string {
  const { date, hour, minute } = parseExpiryAtParts(expiryAt)
  return toDatetimeLocalInputValue(set(date, { hours: hour, minutes: minute, seconds: 0 }))
}

export function expiryAtFromDatetimeLocal(value: string): string {
  const [datePart, timePart = '23:59'] = value.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  const [hour, minute] = timePart.split(':').map(Number)
  return buildExpiryAt(new Date(year, month - 1, day), hour, minute)
}

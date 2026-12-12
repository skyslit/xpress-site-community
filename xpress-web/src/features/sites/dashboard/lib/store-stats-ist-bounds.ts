import type { SalesPeriod } from './store-dashboard.types'

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000

function wallYmdFromDate(d: Date) {
  return { y: d.getFullYear(), month0: d.getMonth(), day: d.getDate() }
}

function istStartOfDayIsoFromParts(y: number, month0: number, day: number) {
  const utcMidnightThatCalendarDay = Date.UTC(y, month0, day, 0, 0, 0, 0)
  return new Date(utcMidnightThatCalendarDay - IST_OFFSET_MS).toISOString()
}

function istEndOfDayIsoFromParts(y: number, month0: number, day: number) {
  const startNextIstDayMs = Date.UTC(y, month0, day + 1, 0, 0, 0, 0) - IST_OFFSET_MS
  return new Date(startNextIstDayMs - 1).toISOString()
}

function istTodayYmd() {
  const s = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const [y, m, d] = s.split('-').map((x) => parseInt(x, 10))
  return { y, month0: m - 1, day: d }
}

function addCalendarDaysUtcParts(y: number, month0: number, day: number, deltaDays: number) {
  const t = new Date(Date.UTC(y, month0, day))
  t.setUTCDate(t.getUTCDate() + deltaDays)
  return { y: t.getUTCFullYear(), month0: t.getUTCMonth(), day: t.getUTCDate() }
}

export type SalesDateBounds = {
  startIso: string
  endIso: string
  timeRange: 'today' | 'week' | 'month' | 'custom'
}

/** Returns null when period is custom but no range is selected yet. */
export function getSalesDateBounds(
  period: SalesPeriod,
  customRange: { start: Date; end: Date } | null,
): SalesDateBounds | null {
  if (period === 'custom') {
    if (!customRange) return null
    const ys = wallYmdFromDate(customRange.start)
    const ye = wallYmdFromDate(customRange.end)
    return {
      startIso: istStartOfDayIsoFromParts(ys.y, ys.month0, ys.day),
      endIso: istEndOfDayIsoFromParts(ye.y, ye.month0, ye.day),
      timeRange: 'custom',
    }
  }

  const today = istTodayYmd()

  if (period === 'last7days') {
    const from = addCalendarDaysUtcParts(today.y, today.month0, today.day, -7)
    return {
      startIso: istStartOfDayIsoFromParts(from.y, from.month0, from.day),
      endIso: istEndOfDayIsoFromParts(today.y, today.month0, today.day),
      timeRange: 'week',
    }
  }

  if (period === 'last30days') {
    const from = addCalendarDaysUtcParts(today.y, today.month0, today.day, -30)
    return {
      startIso: istStartOfDayIsoFromParts(from.y, from.month0, from.day),
      endIso: istEndOfDayIsoFromParts(today.y, today.month0, today.day),
      timeRange: 'month',
    }
  }

  if (period === 'thisMonth') {
    return {
      startIso: istStartOfDayIsoFromParts(today.y, today.month0, 1),
      endIso: istEndOfDayIsoFromParts(today.y, today.month0, today.day),
      timeRange: 'month',
    }
  }

  return {
    startIso: istStartOfDayIsoFromParts(today.y, today.month0, today.day),
    endIso: istEndOfDayIsoFromParts(today.y, today.month0, today.day),
    timeRange: 'today',
  }
}

export function formatDurationHms(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

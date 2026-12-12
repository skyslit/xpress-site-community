import { isToday, isValid, isYesterday, parseISO } from 'date-fns'
import type { NotificationItem } from '../api/notifications.schemas'

export type NotificationSection = {
  title: string
  data: NotificationItem[]
}

type NotificationGroup = 'today' | 'yesterday' | 'last30days'

const SECTION_ORDER: Array<{ key: NotificationGroup; title: string }> = [
  { key: 'today', title: 'Today' },
  { key: 'yesterday', title: 'Yesterday' },
  { key: 'last30days', title: 'Last 30 days' },
]

function getNotificationGroup(value?: string | null): NotificationGroup {
  if (!value) return 'last30days'

  const date = parseISO(value)
  if (!isValid(date)) return 'last30days'
  if (isToday(date)) return 'today'
  if (isYesterday(date)) return 'yesterday'
  return 'last30days'
}

function toTime(value?: string | null): number {
  if (!value) return 0
  const date = parseISO(value)
  return isValid(date) ? date.getTime() : 0
}

export function getUnseenNotificationIds(
  items: NotificationItem[],
  lastUserChecked: string,
): Set<string> {
  const checkedTime = toTime(lastUserChecked)
  const unseen = new Set<string>()

  for (const item of items) {
    if (toTime(item.lastUpdatedAt) > checkedTime) {
      unseen.add(item._id)
    }
  }

  return unseen
}

export function groupNotifications(
  items: NotificationItem[],
  unseenIds: Set<string>,
): NotificationSection[] {
  const highlights: NotificationItem[] = []
  const groups: Record<NotificationGroup, NotificationItem[]> = {
    today: [],
    yesterday: [],
    last30days: [],
  }

  for (const item of items) {
    if (unseenIds.has(item._id)) {
      highlights.push(item)
      continue
    }
    groups[getNotificationGroup(item.lastUpdatedAt)].push(item)
  }

  const sections: NotificationSection[] = []

  if (highlights.length > 0) {
    sections.push({ title: 'Highlights', data: highlights })
  }

  for (const { key, title } of SECTION_ORDER) {
    if (groups[key].length > 0) {
      sections.push({ title, data: groups[key] })
    }
  }

  return sections
}

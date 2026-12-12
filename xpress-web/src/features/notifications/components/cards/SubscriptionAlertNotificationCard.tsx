import { TriangleAlertIcon } from 'lucide-react'
import { formatRelativeTime } from '@/lib/date'
import { useNotificationClickHandler } from '../../lib/run-notification-action'
import type { NotificationCardProps } from './NotificationCardShell'
import { NotificationCardShell, NotificationIcon, NotificationMeta } from './NotificationCardShell'

export function SubscriptionAlertNotificationCard({
  item,
  isUnseen,
  isLastInSection,
  site,
  siteRoles,
  onClose,
}: NotificationCardProps) {
  const onClick = useNotificationClickHandler(item, onClose, siteRoles, site)

  return (
    <NotificationCardShell
      isUnseen={isUnseen}
      isLastInSection={isLastInSection}
      tone="danger"
      onClick={onClick}
    >
      <NotificationIcon tone="danger">
        <TriangleAlertIcon className="size-4" aria-hidden="true" />
      </NotificationIcon>
      <NotificationMeta title={item.title} time={formatRelativeTime(item.lastUpdatedAt)}>
        {item.message || null}
      </NotificationMeta>
    </NotificationCardShell>
  )
}

import { GlobeIcon } from 'lucide-react'
import { formatRelativeTime } from '@/lib/date'
import { useNotificationClickHandler } from '../../lib/run-notification-action'
import type { NotificationCardProps } from './NotificationCardShell'
import { NotificationCardShell, NotificationIcon, NotificationMeta } from './NotificationCardShell'

export function DomainRenewalNotificationCard({
  item,
  isUnseen,
  isLastInSection,
  site,
  siteRoles,
  onClose,
}: NotificationCardProps) {
  const domain = String(item.payload?.domain ?? '').trim() || 'domain'
  const onClick = useNotificationClickHandler(item, onClose, siteRoles, site)

  return (
    <NotificationCardShell
      isUnseen={isUnseen}
      isLastInSection={isLastInSection}
      onClick={onClick}
    >
      <NotificationIcon>
        <GlobeIcon className="size-4" aria-hidden="true" />
      </NotificationIcon>
      <NotificationMeta title={item.title} time={formatRelativeTime(item.lastUpdatedAt)}>
        Prevent your domain <span className="font-semibold text-[#111827]">{domain}</span> from
        expiring to keep your site live. Renew now.
      </NotificationMeta>
    </NotificationCardShell>
  )
}

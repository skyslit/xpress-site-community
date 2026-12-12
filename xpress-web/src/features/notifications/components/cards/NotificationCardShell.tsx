import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { Site } from '@/features/sites/api/sites.api'
import type { NotificationItem } from '../../api/notifications.schemas'

export type NotificationCardProps = {
  item: NotificationItem
  isUnseen: boolean
  isLastInSection: boolean
  site: Site
  siteRoles: string[]
  onClose: () => void
}

type NotificationCardShellProps = {
  isUnseen: boolean
  isLastInSection: boolean
  tone?: 'default' | 'danger'
  align?: 'start' | 'center'
  onClick?: () => void
  'aria-label'?: string
  children: ReactNode
}

export function NotificationCardShell({
  isUnseen,
  isLastInSection,
  tone = 'default',
  align = 'start',
  onClick,
  'aria-label': ariaLabel,
  children,
}: NotificationCardShellProps) {
  const className = cn(
    'group relative flex w-full gap-3 px-4 py-3.5 text-left outline-none transition-colors duration-150',
    align === 'center' ? 'items-center' : 'items-start',
    !isLastInSection && 'border-b border-black/[0.04]',
    onClick && 'cursor-pointer',
    'focus-visible:bg-[#F8FAFC] focus-visible:ring-2 focus-visible:ring-[#407BFF]/35 focus-visible:ring-inset',
    isUnseen
      ? tone === 'danger'
        ? 'bg-[#FEF2F2] hover:bg-[#FEE2E2]/80'
        : 'bg-[#F5F9FF] hover:bg-[#EEF4FF]'
      : 'bg-white hover:bg-[#F8FAFC]',
  )

  const unreadRail =
    isUnseen ? (
      <span
        className={cn(
          'absolute top-3.5 bottom-3.5 left-0 w-[3px] rounded-r-full',
          tone === 'danger' ? 'bg-[#EF4444]' : 'bg-[#407BFF]',
        )}
        aria-hidden="true"
      />
    ) : null

  if (onClick) {
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onClick()
      }
    }

    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={ariaLabel}
        className={className}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        {unreadRail}
        {children}
      </div>
    )
  }

  return (
    <div className={className}>
      {unreadRail}
      {children}
    </div>
  )
}

type NotificationIconProps = {
  tone?: 'default' | 'danger'
  children: ReactNode
}

export function NotificationIcon({ tone = 'default', children }: NotificationIconProps) {
  return (
    <div
      className={cn(
        'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full transition-colors',
        tone === 'danger'
          ? 'bg-[#FEE2E2] text-[#DC2626]'
          : 'bg-[#EEF4FF] text-[#407BFF] group-hover:bg-[#E0EBFF]',
      )}
    >
      {children}
    </div>
  )
}

type NotificationMetaProps = {
  title: string
  time?: string
  children?: ReactNode
}

export function NotificationMeta({ title, time, children }: NotificationMetaProps) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex items-start gap-3">
        <p className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-[1.35] font-semibold tracking-[-0.01em] break-words text-[#111827]">
          {title || 'Notification'}
        </p>
        {time ? (
          <time className="mt-0.5 shrink-0 text-[11px] font-medium text-[#9CA3AF] tabular-nums">
            {time}
          </time>
        ) : null}
      </div>
      {children ? (
        <div className="line-clamp-3 text-[13px] leading-[1.45] font-medium break-words text-[#6B7280]">
          {children}
        </div>
      ) : null}
    </div>
  )
}

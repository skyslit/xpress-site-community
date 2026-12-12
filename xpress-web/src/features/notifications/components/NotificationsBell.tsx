import { useState } from 'react'
import { BellIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Site } from '@/features/sites/api/sites.api'
import { useNotifications } from '../hooks/useNotifications'
import { NotificationsPanel } from './NotificationsPanel'

type NotificationsBellProps = {
  site: Site
}

export function NotificationsBell({ site }: NotificationsBellProps) {
  const [open, setOpen] = useState(false)
  const {
    sections,
    unseenIds,
    badgeCount,
    isPending,
    isError,
    isFetchingNextPage,
    hasNextPage,
    refetch,
    fetchNextPage,
    markAsChecked,
  } = useNotifications(site.siteId)

  const setPanelOpen = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) void refetch()
    else void markAsChecked()
  }

  return (
    <Popover open={open} onOpenChange={setPanelOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-9 shrink-0 text-foreground/80 hover:text-foreground"
          aria-label={
            badgeCount > 0
              ? `Notifications, ${badgeCount} unread`
              : 'Notifications'
          }
          aria-expanded={open}
        >
          <BellIcon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          {badgeCount > 0 ? (
            <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] leading-none font-semibold text-white ring-2 ring-white">
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        className="w-[min(100vw-1.5rem,26rem)] gap-0 overflow-hidden rounded-2xl border border-black/6 bg-white p-0 shadow-[0_16px_48px_-12px_rgba(15,23,42,0.18),0_0_0_1px_rgba(15,23,42,0.04)]"
      >
        <NotificationsPanel
          sections={sections}
          unseenIds={unseenIds}
          badgeCount={badgeCount}
          isPending={isPending}
          isError={isError}
          isFetchingNextPage={isFetchingNextPage}
          hasNextPage={hasNextPage ?? false}
          site={site}
          siteRoles={site.roles}
          onRetry={() => void refetch()}
          onLoadMore={() => void fetchNextPage()}
          onClose={() => setPanelOpen(false)}
        />
      </PopoverContent>
    </Popover>
  )
}

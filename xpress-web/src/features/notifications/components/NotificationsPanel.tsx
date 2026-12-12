import { BellIcon, LoaderCircleIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Site } from '@/features/sites/api/sites.api'
import { getNotificationCard } from './cards/registry'
import type { NotificationSection } from '../lib/group-notifications'

type NotificationsPanelProps = {
  sections: NotificationSection[]
  unseenIds: Set<string>
  badgeCount: number
  isPending: boolean
  isError: boolean
  isFetchingNextPage: boolean
  hasNextPage: boolean
  site: Site
  siteRoles: string[]
  onRetry: () => void
  onLoadMore: () => void
  onClose: () => void
}

export function NotificationsPanel({
  sections,
  unseenIds,
  badgeCount,
  isPending,
  isError,
  isFetchingNextPage,
  hasNextPage,
  site,
  siteRoles,
  onRetry,
  onLoadMore,
  onClose,
}: NotificationsPanelProps) {
  const statusLabel = isPending || isError
    ? null
    : badgeCount > 0
      ? `${badgeCount} new`
      : 'All caught up'

  return (
    <div className="flex h-[min(36rem,78vh)] w-full flex-col overflow-hidden bg-white">
      <header className="flex shrink-0 items-baseline justify-between gap-3 border-b border-black/6 px-4 py-3.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
          Notifications
        </h2>
        {statusLabel ? (
          <p className="text-xs font-medium text-[#9CA3AF] tabular-nums">{statusLabel}</p>
        ) : null}
      </header>

      {isPending ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20">
          <LoaderCircleIcon className="size-6 animate-spin text-[#407BFF]" aria-hidden="true" />
          <p className="text-sm text-[#9CA3AF]">Loading…</p>
        </div>
      ) : isError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 py-20">
          <p className="max-w-[14rem] text-center text-sm leading-relaxed text-[#6B7280]">
            Something went wrong loading your notifications.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={onRetry}
            className="rounded-lg bg-[#407BFF] px-4 font-semibold text-white hover:bg-[#3366E0]"
          >
            Try again
          </Button>
        </div>
      ) : sections.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 py-20">
          <div className="flex size-14 items-center justify-center rounded-full bg-[#F3F4F6]">
            <BellIcon className="size-6 text-[#9CA3AF]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div className="space-y-1 text-center">
            <p className="text-[15px] font-semibold text-[#111827]">No notifications</p>
            <p className="max-w-[15rem] text-sm leading-relaxed text-[#9CA3AF]">
              Orders, reviews, and account alerts will show up here.
            </p>
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {sections.map((section) => (
            <section key={section.title} className="pb-1">
              <div className="sticky top-0 z-10 bg-white/95 px-4 pt-3.5 pb-1.5 backdrop-blur-sm">
                <h3 className="text-[11px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                  {section.title}
                </h3>
              </div>
              <div>
                {section.data.map((item, index) => {
                  const NotificationCard = getNotificationCard(item.cardType)
                  return (
                    <NotificationCard
                      key={item._id}
                      item={item}
                      isUnseen={unseenIds.has(item._id)}
                      isLastInSection={index === section.data.length - 1}
                      site={site}
                      siteRoles={siteRoles}
                      onClose={onClose}
                    />
                  )
                })}
              </div>
            </section>
          ))}

          {hasNextPage ? (
            <div className="flex items-center justify-center px-4 pt-1 pb-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 rounded-lg px-3.5 text-xs font-semibold text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                onClick={onLoadMore}
                disabled={isFetchingNextPage}
              >
                {isFetchingNextPage ? (
                  <>
                    <LoaderCircleIcon
                      className="size-3.5 animate-spin text-[#407BFF]"
                      aria-hidden="true"
                    />
                    Loading
                  </>
                ) : (
                  'Load more'
                )}
              </Button>
            </div>
          ) : (
            <p className="px-4 pt-2 pb-5 text-center text-xs font-medium text-[#D1D5DB]">
              You&apos;re all caught up
            </p>
          )}
        </div>
      )}
    </div>
  )
}

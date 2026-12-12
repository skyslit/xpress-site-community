import { useEffect, useRef } from 'react'
import { format, parseISO } from 'date-fns'
import { HistoryIcon, KeyRoundIcon, Loader2Icon, UserIcon } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import type { ActivityResourceType, AuditLog } from '@/features/sites/api/audit-logs.schemas'
import { formatRelativeTime } from '@/lib/date'
import { apiErrorMessage } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'
import { useResourceActivity } from '../../hooks/useAuditLogs'
import {
  actorLabel,
  describeAuditLog,
  detailLabel,
  detailValue,
  visibleDetails,
} from '../../lib/audit-log-labels'
import { SettingsCard } from '../settings/SettingsCard'

/** Audit entries are written just after a change is saved, so wait briefly before refetching. */
const REFETCH_DELAY_MS = 1500

type ResourceActivityProps = {
  siteId: string
  resourceType: ActivityResourceType
  resourceId: string
  /** Changes whenever the item is updated on the page (for example its updatedAt), to refresh the list. */
  refreshSignal?: unknown
  title?: string
  className?: string
}

const ActivityEntry = ({ log }: { log: AuditLog }) => {
  const Icon = log.actor.type === 'api_key' ? KeyRoundIcon : UserIcon
  const details = visibleDetails(log)
  return (
    <li className="relative flex gap-3 px-4 py-3">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium text-foreground">{describeAuditLog(log)}</p>
        {details.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {details.map(([key, value]) => (
              <span key={key} className="max-w-full truncate rounded bg-muted px-1.5 py-0.5 text-xs">
                <span className="text-muted-foreground">{detailLabel(key)}:</span> {detailValue(value)}
              </span>
            ))}
          </div>
        )}
        <p className="truncate text-xs text-muted-foreground">
          {actorLabel(log.actor)} ·{' '}
          <time
            dateTime={log.createdAt ?? undefined}
            title={log.createdAt ? format(parseISO(log.createdAt), 'd MMM yyyy, h:mm:ss a') : undefined}
          >
            {formatRelativeTime(log.createdAt)}
          </time>
        </p>
      </div>
    </li>
  )
}

/**
 * The change history of one order or product: who changed it, what, and when. Reads from the
 * site's audit log, which keeps 90 days.
 */
export const ResourceActivity = ({
  siteId,
  resourceType,
  resourceId,
  refreshSignal,
  title = 'Activity',
  className,
}: ResourceActivityProps) => {
  const queryClient = useQueryClient()
  const activity = useResourceActivity(siteId, resourceType, resourceId)

  const firstSignal = useRef(refreshSignal)
  useEffect(() => {
    if (refreshSignal === firstSignal.current) return
    const timer = setTimeout(() => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.auditLogs.resource(siteId, resourceType, resourceId),
      })
    }, REFETCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [refreshSignal, queryClient, siteId, resourceType, resourceId])

  const logs = activity.data?.pages.flatMap((page) => page.logs) ?? []

  let body
  if (activity.isPending) {
    body = (
      <div className="flex items-center justify-center px-4 py-6 text-sm text-muted-foreground">
        <Loader2Icon className="mr-2 size-4 animate-spin" aria-hidden="true" />
        Loading activity
      </div>
    )
  } else if (activity.isError) {
    body = (
      <div className="flex flex-col items-center gap-2 px-4 py-6 text-center text-sm text-muted-foreground">
        {apiErrorMessage(activity.error, "Couldn't load activity.")}
        <Button type="button" variant="outline" size="sm" className="cursor-pointer" onClick={() => void activity.refetch()}>
          Try again
        </Button>
      </div>
    )
  } else if (logs.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-1 px-4 py-6 text-center">
        <HistoryIcon className="size-5 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">No activity yet</p>
        <p className="text-xs text-muted-foreground">Changes from the last 90 days appear here.</p>
      </div>
    )
  } else {
    body = (
      <>
        <ul className="divide-y divide-border">
          {logs.map((log) => (
            <ActivityEntry key={log.id} log={log} />
          ))}
        </ul>
        {activity.hasNextPage && (
          <div className="border-t border-border px-4 py-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full cursor-pointer"
              disabled={activity.isFetchingNextPage}
              onClick={() => void activity.fetchNextPage()}
            >
              {activity.isFetchingNextPage ? 'Loading…' : 'Show older activity'}
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <section className={cn('space-y-3', className)}>
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <SettingsCard divided={false}>{body}</SettingsCard>
    </section>
  )
}

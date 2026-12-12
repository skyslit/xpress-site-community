import { format, parseISO } from 'date-fns'
import { HistoryIcon, KeyRoundIcon, UserIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { AuditLog } from '@/features/sites/api/audit-logs.schemas'
import { formatRelativeTime } from '@/lib/date'
import {
  actorLabel,
  actorSecondaryLabel,
  describeAuditLog,
  detailLabel,
  detailValue,
  visibleDetails,
} from '../../../lib/audit-log-labels'

const fullTime = (iso: string | null) => (iso ? format(parseISO(iso), 'd MMM yyyy, h:mm:ss a') : '')

const When = ({ log }: { log: AuditLog }) => (
  <time dateTime={log.createdAt ?? undefined} title={fullTime(log.createdAt)} className="whitespace-nowrap">
    {formatRelativeTime(log.createdAt)}
  </time>
)

const Actor = ({ log }: { log: AuditLog }) => {
  const Icon = log.actor.type === 'api_key' ? KeyRoundIcon : UserIcon
  const secondary = actorSecondaryLabel(log.actor)
  return (
    <div className="flex min-w-0 items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground">{actorLabel(log.actor)}</p>
        {secondary && <p className="truncate text-xs text-muted-foreground">{secondary}</p>}
      </div>
    </div>
  )
}

const Change = ({ log }: { log: AuditLog }) => (
  <div className="min-w-0">
    <p className="font-medium text-foreground">{describeAuditLog(log)}</p>
    {(log.resourceLabel || log.resourceId) && (
      <p className="truncate text-xs text-muted-foreground" title={log.resourceId ?? undefined}>
        {log.resourceLabel ?? <code className="font-mono">{log.resourceId}</code>}
      </p>
    )}
  </div>
)

const Details = ({ log }: { log: AuditLog }) => {
  const details = visibleDetails(log)
  const changed = log.changedFields.filter((field) => !(field in log.details))
  if (details.length === 0 && changed.length === 0) {
    return <span className="text-muted-foreground">—</span>
  }
  return (
    <div className="flex min-w-0 flex-wrap gap-1.5">
      {details.map(([key, value]) => (
        <span key={key} className="max-w-full truncate rounded bg-muted px-1.5 py-0.5 text-xs" title={detailValue(value)}>
          <span className="text-muted-foreground">{detailLabel(key)}:</span> {detailValue(value)}
        </span>
      ))}
      {changed.length > 0 && (
        <span className="max-w-full truncate text-xs text-muted-foreground" title={changed.join(', ')}>
          Changed {changed.length > 4 ? `${changed.slice(0, 4).join(', ')} +${changed.length - 4} more` : changed.join(', ')}
        </span>
      )}
    </div>
  )
}

const HistoryButton = ({ log, onShowHistory }: { log: AuditLog; onShowHistory: (log: AuditLog) => void }) =>
  log.resourceId ? (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="cursor-pointer gap-1.5"
      onClick={() => onShowHistory(log)}
    >
      <HistoryIcon className="size-4" aria-hidden="true" />
      History
    </Button>
  ) : null

type AuditLogsTableProps = {
  logs: AuditLog[]
  /** Hidden when the list is already one item's history. */
  showHistory: boolean
  onShowHistory: (log: AuditLog) => void
}

export const AuditLogsTable = ({ logs, showHistory, onShowHistory }: AuditLogsTableProps) => (
  <>
    <div className="space-y-3 lg:hidden">
      {logs.map((log) => (
        <div key={log.id} className="space-y-3 rounded-xl border border-border bg-white p-4 text-sm shadow-sm dark:bg-card">
          <div className="flex items-start justify-between gap-3">
            <Change log={log} />
            <span className="shrink-0 text-xs text-muted-foreground">
              <When log={log} />
            </span>
          </div>
          <Actor log={log} />
          <Details log={log} />
          {showHistory && <HistoryButton log={log} onShowHistory={onShowHistory} />}
        </div>
      ))}
    </div>

    <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm max-lg:hidden dark:bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-32">When</TableHead>
            <TableHead className="w-56">Changed by</TableHead>
            <TableHead className="w-64">Change</TableHead>
            <TableHead>Details</TableHead>
            {showHistory && <TableHead className="w-28" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.map((log) => (
            <TableRow key={log.id} className="align-top">
              <TableCell className="text-muted-foreground">
                <When log={log} />
              </TableCell>
              <TableCell>
                <Actor log={log} />
              </TableCell>
              <TableCell className="whitespace-normal">
                <Change log={log} />
              </TableCell>
              <TableCell className="whitespace-normal">
                <Details log={log} />
              </TableCell>
              {showHistory && (
                <TableCell className="text-right">
                  <HistoryButton log={log} onShowHistory={onShowHistory} />
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  </>
)

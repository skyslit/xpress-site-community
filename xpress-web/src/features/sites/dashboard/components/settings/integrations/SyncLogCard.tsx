import { PackageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { IntegrationSyncLog } from '@/features/sites/lib/site-integrations'

type SyncLogCardProps = {
  log: IntegrationSyncLog
}

const statusLabel: Record<IntegrationSyncLog['status'], string> = {
  success: 'Synced',
  pending: 'Pending',
  error: 'Failed',
}

export const SyncLogCard = ({ log }: SyncLogCardProps) => {
  const isError = log.status === 'error'
  const isPending = log.status === 'pending'

  return (
    <div className="flex w-full items-start gap-3 rounded-xl border border-border bg-card px-4 py-4 shadow-sm transition-colors hover:bg-muted/30">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          isError
            ? 'bg-destructive/10 text-destructive'
            : isPending
              ? 'bg-amber-500/10 text-amber-700'
              : 'bg-emerald-500/10 text-emerald-700',
        )}
      >
        <PackageIcon className="size-4.5" aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <p className="truncate text-sm font-medium text-foreground">{log.productTitle}</p>
          <span className="text-xs font-medium text-foreground">{log.priceLabel}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={cn(
                'size-1.5 rounded-full',
                log.status === 'success'
                  ? 'bg-success'
                  : log.status === 'pending'
                    ? 'bg-amber-500'
                    : 'bg-destructive',
              )}
              aria-hidden="true"
            />
            {statusLabel[log.status]}
          </span>
          <span>{log.method}</span>
          <span className="truncate">{log.targetLabel}</span>
          <span className="ml-auto">{log.timestampLabel}</span>
        </div>
        {log.errorMessage ? (
          <p className="text-xs text-destructive">{log.errorMessage}</p>
        ) : null}
      </div>
    </div>
  )
}

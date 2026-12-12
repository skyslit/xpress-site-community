import { cn } from '@/lib/utils'
import { IntegrationStatusBadge } from './IntegrationStatusBadge'

type IntegrationAccountStatusCardProps = {
  accountTitle: string
  accountSubtitle?: string
  syncStatus: 'active' | 'inactive'
}

export const IntegrationAccountStatusCard = ({
  accountTitle,
  accountSubtitle,
  syncStatus,
}: IntegrationAccountStatusCardProps) => (
  <div>
    <div className="flex items-start justify-between gap-3 px-4 py-4">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium text-foreground">{accountTitle}</p>
        {accountSubtitle ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{accountSubtitle}</p>
        ) : null}
      </div>
      <IntegrationStatusBadge isConnected className="shrink-0" />
    </div>

    <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3.5">
      <p className="text-sm font-medium text-foreground">Automatic Sync</p>
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1',
          syncStatus === 'active'
            ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20'
            : 'bg-muted text-muted-foreground ring-border',
        )}
      >
        <span
          className={cn(
            'size-1.5 rounded-full',
            syncStatus === 'active' ? 'bg-emerald-500' : 'bg-muted-foreground/50',
          )}
          aria-hidden="true"
        />
        {syncStatus === 'active' ? 'Active' : 'Inactive'}
      </span>
    </div>
  </div>
)

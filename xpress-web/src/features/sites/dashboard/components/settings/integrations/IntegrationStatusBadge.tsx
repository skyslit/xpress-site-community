import { cn } from '@/lib/utils'

type IntegrationStatusBadgeProps = {
  isConnected: boolean
  syncStatus?: 'active' | 'inactive' | null
  className?: string
}

export const IntegrationStatusBadge = ({
  isConnected,
  syncStatus = null,
  className,
}: IntegrationStatusBadgeProps) => {
  if (syncStatus === 'active') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-500/20',
          className,
        )}
      >
        <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
        Sync active
      </span>
    )
  }

  if (isConnected) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-500/20',
          className,
        )}
      >
        <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
        Connected
      </span>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground',
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-muted-foreground/50" aria-hidden="true" />
      Not connected
    </span>
  )
}

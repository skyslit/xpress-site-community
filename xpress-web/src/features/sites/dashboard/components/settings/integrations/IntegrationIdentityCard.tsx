import { cn } from '@/lib/utils'
import { IntegrationStatusBadge } from './IntegrationStatusBadge'

type IntegrationIdentityCardProps = {
  title: string
  description: string
  icon: string
  isConnected?: boolean
  syncStatus?: 'active' | 'inactive' | null
}

export const IntegrationIdentityCard = ({
  title,
  description,
  icon,
  isConnected = false,
  syncStatus = null,
}: IntegrationIdentityCardProps) => (
  <div className="rounded-xl border border-border bg-card px-4 py-4 shadow-sm transition-shadow hover:shadow-md">
    <div className="flex items-start gap-3">
      <span
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#F2F2F7] transition-colors',
          isConnected && 'bg-action/10',
        )}
      >
        <img src={icon} alt="" className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-foreground">{title}</p>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
          <IntegrationStatusBadge
            isConnected={isConnected}
            syncStatus={syncStatus}
          />
        </div>
      </div>
    </div>
  </div>
)

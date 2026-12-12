import type { ReactNode } from 'react'
import { SettingsIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type IntegrationBrowseRowProps = {
  icon: ReactNode
  label: string
  description?: string
  isConnected?: boolean
  actionLabel?: string
  onClick: () => void
}

export const IntegrationBrowseRow = ({
  icon,
  label,
  description,
  isConnected = false,
  actionLabel,
  onClick,
}: IntegrationBrowseRowProps) => (
  <div className="flex items-center gap-3 px-3 py-3.5 transition-colors hover:bg-muted/40">
    <span
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-lg',
        isConnected ? 'bg-action/10' : 'bg-[#F2F2F7]',
      )}
    >
      {icon}
    </span>

    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium text-foreground">{label}</p>
      {description ? (
        <p className="truncate text-xs text-muted-foreground">{description}</p>
      ) : null}
    </div>

    {isConnected ? (
      <div className="flex shrink-0 items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="inline-block size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
          Connected
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          onClick={onClick}
          aria-label={`Manage ${label}`}
          className="rounded-full border-action text-action hover:bg-card"
        >
          <SettingsIcon className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    ) : (
      <Button
        type="button"
        variant="action"
        size="xs"
        onClick={onClick}
        aria-label={actionLabel ? `${actionLabel} ${label}` : `Connect ${label}`}
        className="rounded-full bg-[#216ADE] px-4 font-inter font-semibold text-white hover:bg-[#216ADE]/90"
      >
        {actionLabel ?? 'Connect'}
      </Button>
    )}
  </div>
)

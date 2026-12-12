import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type IntegrationActionsBarProps = {
  primaryLabel?: string
  primaryDisabled?: boolean
  onPrimary?: () => void
  showDisconnect?: boolean
  disconnectDisabled?: boolean
  onDisconnect?: () => void
  className?: string
}

export const IntegrationActionsBar = ({
  primaryLabel,
  primaryDisabled = false,
  onPrimary,
  showDisconnect = false,
  disconnectDisabled = false,
  onDisconnect,
  className,
}: IntegrationActionsBarProps) => {
  const hasPrimary = Boolean(primaryLabel && onPrimary)
  const hasDisconnect = Boolean(showDisconnect && onDisconnect)

  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 bg-card/80 px-4 py-3 sm:flex-row sm:items-center',
        hasPrimary ? 'sm:justify-between' : 'sm:justify-end',
        className,
      )}
    >
      {hasDisconnect ? (
        <Button
          type="button"
          variant="outline"
          className="border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
          disabled={disconnectDisabled}
          onClick={onDisconnect}
        >
          Disconnect
        </Button>
      ) : (
        <span className="hidden sm:block" />
      )}
      {hasPrimary ? (
        <Button
          type="button"
          variant="action"
          disabled={primaryDisabled}
          onClick={onPrimary}
          className="sm:min-w-28"
        >
          {primaryLabel}
        </Button>
      ) : null}
    </div>
  )
}


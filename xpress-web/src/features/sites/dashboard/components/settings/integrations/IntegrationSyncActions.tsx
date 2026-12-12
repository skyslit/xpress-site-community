import type { ReactNode } from 'react'
import { PauseIcon, PlayIcon, ScrollTextIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

type IntegrationSyncActionsProps = {
  syncStatus: 'active' | 'inactive'
  onStartSync: () => void
  onPauseSync: () => void
  onViewLogs: () => void
}

export const IntegrationSyncActions = ({
  syncStatus,
  onStartSync,
  onPauseSync,
  onViewLogs,
}: IntegrationSyncActionsProps) => {
  if (syncStatus === 'active') {
    return (
      <div className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:flex-wrap">
        <Button type="button" variant="outline" className="gap-1.5 sm:flex-1" onClick={onViewLogs}>
          <ScrollTextIcon className="size-4" aria-hidden="true" />
          View Sync Logs
        </Button>
        <Button
          type="button"
          variant="outline"
          className="gap-1.5 border-amber-500/30 text-amber-800 hover:bg-amber-500/5 sm:flex-1"
          onClick={onPauseSync}
        >
          <PauseIcon className="size-4" aria-hidden="true" />
          Pause Sync
        </Button>
      </div>
    )
  }

  return (
    <div className="px-4 py-4">
      <Button type="button" variant="action" className="w-full gap-1.5" onClick={onStartSync}>
        <PlayIcon className="size-4" aria-hidden="true" />
        Start Sync
      </Button>
    </div>
  )
}

type IntegrationOauthConnectedLayoutProps = {
  status: ReactNode
  selectors: ReactNode
  syncActions?: ReactNode
  footer: ReactNode
}

/** Single divided card for OAuth integrations after connect. */
export const IntegrationOauthConnectedLayout = ({
  status,
  selectors,
  syncActions,
  footer,
}: IntegrationOauthConnectedLayoutProps) => (
  <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm divide-y divide-border">
    {status}
    {selectors}
    {syncActions}
    {footer}
  </div>
)

import { InfoIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

type ShiprocketCardProps = {
  name: string
  description?: string
  logoUrl?: string
  connected: boolean
  loading?: boolean
  disconnectLoading?: boolean
  onConnect: () => void
  onDisconnect: () => void
}

export const ShiprocketCard = ({
  name,
  description,
  logoUrl,
  connected,
  loading = false,
  disconnectLoading = false,
  onConnect,
  onDisconnect,
}: ShiprocketCardProps) => {
  const connectedText = description || 'Schedule courier pickup for confirmed orders from the order details page.'
  const brand = logoUrl ? (
    <img src={logoUrl} alt={name} className="h-5 w-auto" />
  ) : (
    <span className="text-sm font-semibold text-foreground">{name}</span>
  )
  return (
  <div className="rounded-xl border border-border bg-card px-4 py-4 shadow-sm">
    {connected ? (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {brand}

        <div className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-white py-0 pr-1.5 pl-2.5 text-[0.8125rem] font-medium text-emerald-800">
          <span
            className="size-1.5 shrink-0 rounded-full bg-emerald-800"
            aria-hidden="true"
          />
          Connected
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center text-emerald-800"
                  aria-label="Connected details"
                >
                  <InfoIcon className="size-3.5" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-left">
                {connectedText}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onDisconnect}
            disabled={loading || disconnectLoading}
            loading={disconnectLoading}
          >
            Disconnect
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onConnect} disabled={loading}>
            Reconnect
          </Button>
        </div>
      </div>
    ) : (
      <>
        <div className="flex items-start justify-between gap-3">
          {brand}
          <Button type="button" variant="action" size="sm" onClick={onConnect} disabled={loading}>
            Connect
          </Button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {loading
            ? 'Checking your Shiprocket connection…'
            : description || 'Connect this provider to schedule courier pickups.'}
        </p>
      </>
    )}
  </div>
  )
}

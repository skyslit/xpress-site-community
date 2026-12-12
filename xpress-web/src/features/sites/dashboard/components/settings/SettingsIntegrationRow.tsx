import { SettingsIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

type SettingsIntegrationRowProps = {
  icon: string
  label: string
  isConnected?: boolean
  onClick: () => void
}

export const SettingsIntegrationRow = ({
  icon,
  label,
  isConnected = false,
  onClick,
}: SettingsIntegrationRowProps) => (
  <div className="flex items-center gap-3 px-3 py-3.5">
    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F2F2F7]">
      <img src={icon} alt="" className="size-5" aria-hidden="true" />
    </span>

    <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{label}</span>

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
        aria-label={`Connect ${label}`}
        className="rounded-full bg-[#216ADE] px-4 font-inter font-semibold text-white hover:bg-[#216ADE]/90"
      >
        Connect
      </Button>
    )}
  </div>
)

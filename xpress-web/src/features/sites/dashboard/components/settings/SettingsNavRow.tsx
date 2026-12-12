import type { ReactNode } from 'react'
import { ChevronRightIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type SettingsNavRowProps = {
  icon: ReactNode
  label: string
  description?: string
  destructive?: boolean
  disabled?: boolean
  onClick: () => void
}

export const SettingsNavRow = ({
  icon,
  label,
  description,
  destructive = false,
  disabled = false,
  onClick,
}: SettingsNavRowProps) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    aria-label={label}
    className={cn(
      'flex w-full cursor-pointer items-center gap-3 px-3 py-3.5 text-left transition-colors',
      'hover:bg-muted/50 active:bg-muted/70',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
      'disabled:pointer-events-none disabled:opacity-50',
    )}
  >
    {icon}

    <span className="min-w-0 flex-1">
      <span
        className={cn(
          'block text-sm font-medium text-foreground',
          destructive && 'text-destructive',
        )}
      >
        {label}
      </span>
      {description && (
        <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
      )}
    </span>

    <ChevronRightIcon
      className="size-4 shrink-0 text-muted-foreground/70"
      aria-hidden="true"
    />
  </button>
)

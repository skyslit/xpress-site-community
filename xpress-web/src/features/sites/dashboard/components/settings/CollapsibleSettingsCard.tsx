import type { ReactNode } from 'react'
import { ChevronDownIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type CollapsibleSettingsCardProps = {
  title: string
  summary?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  className?: string
}

/** Settings card with expand/collapse for optional or advanced sections. */
export const CollapsibleSettingsCard = ({
  title,
  summary,
  open,
  onOpenChange,
  children,
  className,
}: CollapsibleSettingsCardProps) => (
  <section className={cn('space-y-3', className)}>
    <button
      type="button"
      onClick={() => onOpenChange(!open)}
      className={cn(
        'flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors',
        open
          ? 'px-0'
          : 'rounded-xl border border-border bg-card px-4 py-3 shadow-sm hover:bg-muted/40',
      )}
      aria-expanded={open}
    >
      <div className="min-w-0 space-y-0.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {!open && summary ? (
          <p className="font-inter text-xs tabular-nums text-muted-foreground">{summary}</p>
        ) : null}
      </div>
      <ChevronDownIcon
        className={cn(
          'size-5 shrink-0 text-muted-foreground transition-transform',
          open && 'rotate-180',
        )}
        aria-hidden="true"
      />
    </button>

    {open ? (
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        {children}
      </div>
    ) : null}
  </section>
)

import { ChevronRightIcon, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type PolicyDocumentRowProps = {
  title: string
  description: string
  icon: LucideIcon
  onClick: () => void
  className?: string
}

export const PolicyDocumentRow = ({
  title,
  description,
  icon: Icon,
  onClick,
  className,
}: PolicyDocumentRowProps) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'flex w-full min-w-0 cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors',
      'hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
      className,
    )}
    aria-label={title}
  >
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-action/10 text-action">
      <Icon className="size-4.5" aria-hidden="true" />
    </span>
    <span className="min-w-0 flex-1 space-y-0.5">
      <span className="block text-sm font-medium text-foreground">{title}</span>
      <span className="block text-xs text-muted-foreground">{description}</span>
    </span>
    <ChevronRightIcon
      className="size-4 shrink-0 text-muted-foreground/70"
      aria-hidden="true"
    />
  </button>
)

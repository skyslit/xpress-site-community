import type { ReactNode } from 'react'
import { InfoIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type TaxConfigSummaryCardProps = {
  title: string
  body?: string
  children?: ReactNode
  meta?: string | null
  className?: string
}

export const TaxConfigSummaryCard = ({
  title,
  body,
  children,
  meta,
  className,
}: TaxConfigSummaryCardProps) => (
  <div
    className={cn(
      'rounded-xl border border-border bg-card px-4 py-3.5 shadow-sm transition-shadow hover:shadow-md',
      className,
    )}
  >
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-action/10 text-action">
        <InfoIcon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {children ??
          (body ? (
            <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
          ) : null)}
        {meta ? <p className="text-xs text-muted-foreground/80">{meta}</p> : null}
      </div>
    </div>
  </div>
)

import { CheckCircle2Icon, CircleIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type CouponSelectOption<T extends string | boolean> = {
  value: T
  label: string
  description?: string
}

type CouponSelectCardsProps<T extends string | boolean> = {
  options: CouponSelectOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Accessible name for the radiogroup */
  legend: string
  className?: string
}

export function CouponSelectCards<T extends string | boolean>({
  options,
  value,
  onChange,
  legend,
  className,
}: CouponSelectCardsProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={legend}
      className={cn(
        'grid gap-2',
        options.length === 2 && 'grid-cols-2',
        options.length === 3 && 'grid-cols-2 [&>:last-child]:col-span-2',
        options.length !== 2 && options.length !== 3 && 'grid-cols-1',
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex min-w-0 cursor-pointer items-start justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              selected
                ? 'border-action/40 bg-action/5 text-foreground'
                : 'border-border bg-card text-muted-foreground hover:bg-muted/40',
            )}
          >
            <span className="min-w-0 space-y-0.5">
              <span className="block text-sm font-medium leading-snug text-foreground">
                {option.label}
              </span>
              {option.description ? (
                <span className="block text-xs leading-snug text-muted-foreground">
                  {option.description}
                </span>
              ) : null}
            </span>
            {selected ? (
              <CheckCircle2Icon className="mt-0.5 size-4.5 shrink-0 text-action" aria-hidden="true" />
            ) : (
              <CircleIcon
                className="mt-0.5 size-4.5 shrink-0 text-muted-foreground/50"
                aria-hidden="true"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}

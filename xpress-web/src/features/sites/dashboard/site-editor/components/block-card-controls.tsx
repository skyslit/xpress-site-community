import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, StarIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  formatTestimonialRating,
  normalizeTestimonialRating,
  stepTestimonialRating,
} from '../lib/testimonial-rating'

export function BlockSettingsRow({
  label,
  value,
  actionLabel,
  onAction,
}: {
  label: string
  value?: string
  actionLabel: string
  onAction: () => void
}) {
  return (
    <div className="mb-2 flex items-center gap-3 rounded-lg bg-muted px-3.5 py-3">
      <div className="min-w-0 flex-1 text-sm text-foreground">
        <span>{label}: </span>
        <span className="text-action-link underline underline-offset-2">{value || '—'}</span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onAction}
        className="h-auto shrink-0 rounded-full border-border bg-card px-3.5 py-1.5 text-[13px] font-semibold text-action-link shadow-none"
      >
        {actionLabel}
      </Button>
    </div>
  )
}

export function MoreSettingsButton({
  onClick,
  compact = false,
}: {
  onClick: () => void
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between rounded-lg bg-muted text-left text-foreground',
        compact ? 'px-2.5 py-1.5 text-xs' : 'mt-2 px-3.5 py-3 text-sm',
      )}
    >
      More settings
      <ChevronRightIcon className={compact ? 'size-3.5 text-muted-foreground' : 'size-4 text-muted-foreground'} />
    </button>
  )
}

export function InlineReorderControls({
  index,
  total,
  onMove,
  onRemove,
  removeDisabled,
}: {
  index: number
  total: number
  onMove: (direction: 'up' | 'down') => void
  onRemove?: () => void
  removeDisabled?: boolean
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={index === 0}
        onClick={() => onMove('up')}
        aria-label="Move up"
      >
        <ChevronUpIcon className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={index >= total - 1}
        onClick={() => onMove('down')}
        aria-label="Move down"
      >
        <ChevronDownIcon className="size-4" />
      </Button>
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={removeDisabled}
          onClick={onRemove}
          aria-label="Remove"
        >
          <Trash2Icon className="size-4" />
        </Button>
      ) : null}
    </div>
  )
}

export function RatingStepper({
  value,
  onChange,
  className,
}: {
  value: number
  onChange: (next: number) => void
  className?: string
}) {
  const rating = normalizeTestimonialRating(value)
  return (
    <div className={cn('flex items-center justify-center gap-2', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label="Decrease rating"
        onClick={() => onChange(stepTestimonialRating(rating, -0.5))}
      >
        −
      </Button>
      <div className="flex items-center gap-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <StarIcon
            key={i}
            className={cn(
              'size-4',
              i < Math.floor(rating)
                ? 'fill-amber-400 text-amber-400'
                : i < rating
                  ? 'fill-amber-400/50 text-amber-400'
                  : 'text-muted-foreground/40',
            )}
          />
        ))}
        <span className="ml-1 text-sm font-medium tabular-nums">
          {formatTestimonialRating(rating)}
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label="Increase rating"
        onClick={() => onChange(stepTestimonialRating(rating, 0.5))}
      >
        +
      </Button>
    </div>
  )
}

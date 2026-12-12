import { StarIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type ProductRatingStarsProps = {
  rating: number
  size?: 'sm' | 'md'
  className?: string
  onChange?: (rating: number) => void
}

export const ProductRatingStars = ({
  rating,
  size = 'md',
  className,
  onChange,
}: ProductRatingStarsProps) => {
  const fullStars = Math.min(5, Math.max(0, Math.round(rating)))
  const iconSize = size === 'sm' ? 'size-3.5' : 'size-4'

  return (
    <div
      className={cn('inline-flex items-center gap-0.5', className)}
      role={onChange ? 'radiogroup' : undefined}
      aria-label={onChange ? 'Rating' : undefined}
      aria-hidden={onChange ? undefined : true}
    >
      {Array.from({ length: 5 }, (_, index) => {
        const value = index + 1
        const starClassName = cn(
          iconSize,
          index < fullStars
            ? 'fill-amber-400 text-amber-400'
            : 'fill-muted text-muted-foreground/40'
        )

        if (!onChange) {
          return <StarIcon key={index} className={starClassName} />
        }

        return (
          <button
            key={index}
            type="button"
            role="radio"
            aria-checked={fullStars === value}
            aria-label={`${value} stars`}
            onClick={() => onChange(value)}
            className="cursor-pointer rounded-sm p-0.5 transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <StarIcon className={starClassName} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}

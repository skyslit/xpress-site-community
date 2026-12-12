import { SearchIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type ProductSearchInputProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  autoFocus?: boolean
  className?: string
  'aria-label'?: string
}

export const ProductSearchInput = ({
  value,
  onChange,
  placeholder = 'Search products...',
  autoFocus = false,
  className,
  'aria-label': ariaLabel = 'Search products',
}: ProductSearchInputProps) => (
  <div className={cn('relative', className)}>
    <SearchIcon
      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      aria-hidden="true"
    />
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="pl-9"
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      autoComplete="off"
    />
  </div>
)

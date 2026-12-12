import { CheckIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import {
  getStockFilterLabel,
  STOCK_FILTERS,
  type StockFilter,
} from '@/features/sites/lib/products'

/** Ionicons `filter-outline` — three lines of decreasing width. */
const FilterOutlineIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 512 512" className={cn('size-4.5', className)} aria-hidden="true">
    <path
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={32}
      d="M32 144h448M112 256h288M208 368h96"
    />
  </svg>
)

type StockFilterMenuProps = {
  value: StockFilter
  onChange: (value: StockFilter) => void
}

export const StockFilterMenu = ({ value, onChange }: StockFilterMenuProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Filter products by stock"
        className="size-7.5 rounded-full border-[#D3D7E5] bg-white text-black hover:bg-muted/40 hover:text-black lg:h-7.5 lg:w-auto lg:gap-1.5 lg:px-3 dark:border-border dark:bg-background"
      >
        <FilterOutlineIcon className="size-4 text-black" />
        <span className="hidden font-medium text-black lg:inline">Filter</span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-52 p-0 py-1.5">
      <p className="px-3.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.6px] text-muted-foreground">
        Stock
      </p>
      {STOCK_FILTERS.map((row) => (
        <DropdownMenuItem
          key={row.key}
          onClick={() => onChange(row.key)}
          className="justify-between gap-3 rounded-none px-3.5 py-3 text-[15px]"
        >
          {row.label}
          {value === row.key ? (
            <CheckIcon className="size-4.5 text-[#0C4BD6]" aria-hidden="true" />
          ) : (
            <span className="size-4.5" aria-hidden="true" />
          )}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
)

export const StockFilterChip = ({
  value,
  onClear,
}: {
  value: StockFilter
  onClear: () => void
}) => {
  if (value === 'all') return null

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs font-medium text-[#636366] dark:text-muted-foreground">Filter:</span>
      <span className="inline-flex max-w-[85%] items-center rounded-[14px] border border-[#0C4BD6] bg-[#EEF4FF] py-0.5 pl-2 pr-0.5 text-xs font-medium text-[#0C4BD6] dark:border-accent dark:bg-accent-muted dark:text-accent">
        <span className="truncate">{getStockFilterLabel(value)}</span>
        <button
          type="button"
          onClick={onClear}
          className="ml-0.5 cursor-pointer rounded-full p-0.5 text-[#3C3C43] hover:opacity-60 dark:text-accent"
          aria-label="Clear stock filter"
        >
          <XIcon className="size-3.75" aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}

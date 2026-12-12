import { LayoutGridIcon, ListIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ProductsView = 'grid' | 'table'

type ProductsViewSwitcherProps = {
  view: ProductsView
  onChange: (view: ProductsView) => void
}

export const ProductsViewSwitcher = ({ view, onChange }: ProductsViewSwitcherProps) => (
  <div className="hidden rounded-lg border border-border lg:flex">
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="Grid view"
      aria-pressed={view === 'grid'}
      onClick={() => onChange('grid')}
      className={cn('rounded-r-none', view === 'grid' && 'bg-muted text-foreground')}
    >
      <LayoutGridIcon aria-hidden="true" />
    </Button>
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="Table view"
      aria-pressed={view === 'table'}
      onClick={() => onChange('table')}
      className={cn('rounded-l-none', view === 'table' && 'bg-muted text-foreground')}
    >
      <ListIcon aria-hidden="true" />
    </Button>
  </div>
)

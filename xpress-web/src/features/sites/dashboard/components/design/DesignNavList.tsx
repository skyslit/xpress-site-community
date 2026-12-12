import type { LucideIcon } from 'lucide-react'
import { ChevronRightIcon } from 'lucide-react'
import type { DesignNavId, DesignNavItem } from '../../lib/design.config'

type DesignNavListProps = {
  title: string
  items: DesignNavItem[]
  onItemClick: (id: DesignNavId) => void
}

function DesignNavIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#F5F5F5] dark:bg-muted">
      <Icon className="size-4 text-black dark:text-foreground" strokeWidth={1.75} aria-hidden="true" />
    </span>
  )
}

/** Design hub nav list — Expo site-design row look. */
export const DesignNavList = ({ title, items, onItemClick }: DesignNavListProps) => (
  <section className="space-y-3">
    <h2 className="font-plex text-[15px] font-medium text-black dark:text-foreground">{title}</h2>
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onItemClick(item.id)}
          aria-label={item.label}
          className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <DesignNavIcon icon={item.icon} />
          <span className="min-w-0 flex-1">
            <span className="mb-0.5 block font-plex text-sm font-medium text-black dark:text-foreground">
              {item.label}
            </span>
            <span className="block font-plex text-xs leading-4 text-[#585858] dark:text-muted-foreground">
              {item.description}
            </span>
          </span>
          <ChevronRightIcon
            className="size-3.5 shrink-0 text-black dark:text-foreground"
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  </section>
)

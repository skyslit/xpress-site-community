import type { ReactNode } from 'react'
import { useSidebar } from '@/app/layouts/SidebarContext'
import { cn } from '@/lib/utils'

/** Fixed save/cancel bar for new & edit product pages. */
export const ProductFormStickyFooter = ({ children }: { children: ReactNode }) => {
  const { collapsed } = useSidebar()

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white px-6 py-3 dark:bg-background',
        collapsed ? 'md:left-16' : 'md:left-64',
      )}
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col-reverse gap-2 sm:flex-row sm:justify-end xl:max-w-5xl 2xl:max-w-7xl">
        {children}
      </div>
    </div>
  )
}

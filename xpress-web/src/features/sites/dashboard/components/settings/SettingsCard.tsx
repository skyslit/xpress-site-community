import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type SettingsCardProps = {
  title?: string
  children: ReactNode
  className?: string
  /** List panels use dividers between children. Disable for free-form content. */
  divided?: boolean
}

/** Settings surface: optional section title + card panel. */
export const SettingsCard = ({
  title,
  children,
  className,
  divided = true,
}: SettingsCardProps) => {
  const panel = (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-card shadow-sm',
        divided && 'divide-y divide-border',
        !title && className,
      )}
    >
      {children}
    </div>
  )

  if (!title) return panel

  return (
    <section className={cn('space-y-3', className)}>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {panel}
    </section>
  )
}

import { Loader2Icon } from 'lucide-react'
import { cn } from '@/lib/utils'

type ScreenLoaderProps = {
  label?: string
  /** `viewport` for full-page loads; `parent` inside AppShell `<main>` to avoid overflow. */
  fill?: 'viewport' | 'parent'
}

/**
 * Loading state for session restore, route transitions, and in-shell sections.
 */
export const ScreenLoader = ({
  label = 'Loading',
  fill = 'viewport',
}: ScreenLoaderProps) => (
  <div
    role="status"
    aria-live="polite"
    className={cn(
      'flex w-full items-center justify-center bg-white dark:bg-background',
      fill === 'viewport' ? 'min-h-svh' : 'min-h-full flex-1',
    )}
  >
    <Loader2Icon
      className="size-6 animate-spin text-muted-foreground"
      aria-hidden="true"
    />
    <span className="sr-only">{label}</span>
  </div>
)

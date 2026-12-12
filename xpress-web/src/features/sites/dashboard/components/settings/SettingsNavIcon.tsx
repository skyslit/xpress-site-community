import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Expo store-settings icon tile: circular #F0F7FF + colored SVG */
export const StoreSettingsIcon = ({ src }: { src: string }) => (
  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#F0F7FF]">
    <img src={src} alt="" className="size-6" aria-hidden="true" />
  </span>
)

export const LucideSettingsIcon = ({
  icon: Icon,
  destructive = false,
}: {
  icon: LucideIcon
  destructive?: boolean
}) => (
  <span
    className={cn(
      'flex size-9 shrink-0 items-center justify-center rounded-lg',
      destructive ? 'bg-destructive/10' : 'bg-muted/80',
    )}
  >
    <Icon
      className={cn(
        'size-4.5',
        destructive ? 'text-destructive' : 'text-muted-foreground',
      )}
      aria-hidden="true"
    />
  </span>
)

export const settingsNavIcon = (
  icon: string | LucideIcon,
  options?: { destructive?: boolean },
): ReactNode => {
  if (typeof icon === 'string') {
    return <StoreSettingsIcon src={icon} />
  }
  return <LucideSettingsIcon icon={icon} destructive={options?.destructive} />
}

import type { LucideIcon } from 'lucide-react'
import { InfinityIcon, Link2Icon, ShoppingBagIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type IntegrationOAuthConnectCardProps = {
  provider: 'meta' | 'google'
  title: string
  helper: string
  onConnect: () => void
}

const PROVIDER_META: Record<
  'meta' | 'google',
  { icon: LucideIcon; iconClass: string; tileClass: string; buttonLabel: string }
> = {
  meta: {
    icon: InfinityIcon,
    iconClass: 'text-integration-meta',
    tileClass: 'bg-integration-meta/10',
    buttonLabel: 'Connect with Meta',
  },
  google: {
    icon: ShoppingBagIcon,
    iconClass: 'text-integration-google',
    tileClass: 'bg-integration-google/10',
    buttonLabel: 'Connect with Google',
  },
}

export const IntegrationOAuthConnectCard = ({
  provider,
  title,
  helper,
  onConnect,
}: IntegrationOAuthConnectCardProps) => {
  const { icon: Icon, iconClass, tileClass, buttonLabel } = PROVIDER_META[provider]

  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:gap-4">
      <span
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-xl',
          tileClass,
        )}
      >
        <Icon className={cn('size-5', iconClass)} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{helper}</p>
      </div>

      <Button
        type="button"
        variant="action"
        className="w-full shrink-0 gap-1.5 sm:w-auto"
        onClick={onConnect}
      >
        <Link2Icon className="size-4" aria-hidden="true" />
        {buttonLabel}
      </Button>
    </div>
  )
}

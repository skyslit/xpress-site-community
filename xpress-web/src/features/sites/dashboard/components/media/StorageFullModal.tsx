import {
  ArrowUpRightIcon,
  HardDriveIcon,
  Trash2Icon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import {
  formatBytesShort,
  type SiteMediaUsage,
} from '@/features/sites/api/site-files.api'
import { useOpenPaymentPage } from '@/features/sites/hooks/useOpenPaymentPage'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { getCurrentReturnPath } from '@/features/sites/lib/payment-redirect'
import { cn } from '@/lib/utils'
import {
  canUpgradeMediaQuota,
  isMediaQuotaExceeded,
} from './media-quota'

type StorageFullModalProps = {
  open: boolean
  usage: SiteMediaUsage | null
  onClose: () => void
  /** Opens the media library (or equivalent) so the user can delete files. */
  onFreeSpace?: () => void
}

function usagePercent(usage: SiteMediaUsage): number {
  if (usage.limitBytes <= 0) return 100
  return Math.min(100, Math.round((usage.usedBytes / usage.limitBytes) * 100))
}

export const StorageFullModal = ({
  open,
  usage,
  onClose,
  onFreeSpace,
}: StorageFullModalProps) => {
  const { site } = useSiteDashboardContext()
  const { openPaymentPage, isOpening, error } = useOpenPaymentPage()
  const showUpgrade = canUpgradeMediaQuota(usage?.plan)
  const isFull = isMediaQuotaExceeded(usage)
  const overBytes =
    usage != null ? Math.max(0, usage.usedBytes - usage.limitBytes) : 0
  const percent = usage != null ? usagePercent(usage) : null

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isFull ? 'Storage full' : 'Not enough storage'}
          </DialogTitle>
          <DialogDescription>
            {isFull
              ? `New uploads are blocked until you free space${showUpgrade ? ' or upgrade your plan' : ''}.`
              : `This upload needs more space than your plan has left. Free space${showUpgrade ? ' or upgrade' : ''} to continue.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex justify-center">
            <div
              className={cn(
                'flex size-14 items-center justify-center rounded-full',
                isFull ? 'bg-destructive/10' : 'bg-warning/10',
              )}
            >
              <HardDriveIcon
                className={cn(
                  'size-7',
                  isFull ? 'text-destructive' : 'text-warning',
                )}
                aria-hidden="true"
              />
            </div>
          </div>

          {usage != null ? (
            <div className="space-y-2 rounded-lg border border-border px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium text-foreground">
                  Media storage
                </p>
                <p
                  className={cn(
                    'text-xs tabular-nums',
                    isFull ? 'text-destructive' : 'text-warning',
                  )}
                >
                  {formatBytesShort(usage.usedBytes)} /{' '}
                  {formatBytesShort(usage.limitBytes)}
                </p>
              </div>
              <Progress
                value={percent ?? 0}
                className={cn(
                  'h-2',
                  isFull
                    ? '[&_[data-slot=progress-indicator]]:bg-destructive'
                    : '[&_[data-slot=progress-indicator]]:bg-warning',
                )}
                aria-label={`Storage ${percent ?? 0}% full`}
              />
              <p className="text-xs text-muted-foreground">
                {overBytes > 0
                  ? `${formatBytesShort(overBytes)} over your plan limit`
                  : isFull
                    ? 'You have used all available storage on this plan'
                    : `${percent}% used · ${formatBytesShort(Math.max(0, usage.limitBytes - usage.usedBytes))} left`}
              </p>
            </div>
          ) : null}

          {error ? (
            <p className="text-center text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col [&>button]:flex-none">
          {showUpgrade ? (
            <Button
              className="w-full"
              loading={isOpening}
              onClick={() =>
                void openPaymentPage({
                  site,
                  mode: 'change_plan',
                  returnTo: getCurrentReturnPath(),
                })
              }
            >
              Upgrade for more storage
              <ArrowUpRightIcon className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {onFreeSpace ? (
            <Button
              variant={showUpgrade ? 'outline' : 'default'}
              className="w-full"
              onClick={onFreeSpace}
            >
              <Trash2Icon className="size-4" aria-hidden="true" />
              Free up space in library
            </Button>
          ) : null}
          <Button variant="ghost" className="w-full" onClick={onClose}>
            Not now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

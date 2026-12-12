import { ArrowUpRightIcon, UsersIcon } from 'lucide-react'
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
import { useOpenPaymentPage } from '@/features/sites/hooks/useOpenPaymentPage'
import { getCurrentReturnPath } from '@/features/sites/lib/payment-redirect'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type UserLimitDialogProps = {
  open: boolean
  message: string | undefined
  seatsUsed: number
  userLimit: number | undefined
  canUpgrade: boolean
  onClose: () => void
}

function usagePercent(seatsUsed: number, userLimit: number): number {
  if (userLimit <= 0) return 100
  return Math.min(100, Math.round((seatsUsed / userLimit) * 100))
}

export const UserLimitDialog = ({
  open,
  message,
  seatsUsed,
  userLimit,
  canUpgrade,
  onClose,
}: UserLimitDialogProps) => {
  const { site } = useSiteDashboardContext()
  const { openPaymentPage, isOpening, error } = useOpenPaymentPage()
  const percent = userLimit != null ? usagePercent(seatsUsed, userLimit) : null

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[calc(100%-2rem)] gap-0 overflow-hidden p-0 sm:max-w-[26.5rem]">
        <div className="space-y-5 px-6 pt-6 pb-5">
          <div className="flex items-start gap-3 pr-8">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/70">
              <UsersIcon className="size-4 text-foreground" aria-hidden="true" />
            </div>
            <DialogHeader className="gap-1.5 text-left">
              <DialogTitle className="text-base">User limit reached</DialogTitle>
              <DialogDescription className="text-pretty leading-5">
                {message}
              </DialogDescription>
            </DialogHeader>
          </div>

          {userLimit != null && percent != null ? (
            <div className="rounded-lg border border-border bg-background px-3.5 py-3">
              <div className="mb-2.5 flex items-baseline justify-between gap-3">
                <p className="text-sm text-muted-foreground">Seats used</p>
                <p className="text-sm font-medium tabular-nums text-foreground">
                  {seatsUsed}
                  <span className="font-normal text-muted-foreground">
                    {' '}
                    of {userLimit}
                  </span>
                </p>
              </div>
              <Progress
                value={percent}
                className="h-1.5 bg-muted [&_[data-slot=progress-indicator]]:bg-foreground"
                aria-label={`${seatsUsed} of ${userLimit} users`}
              />
            </div>
          ) : null}

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="border-t border-border bg-muted/40 px-6 py-3.5">
          <Button variant="outline" onClick={onClose}>
            Not now
          </Button>
          {canUpgrade ? (
            <Button
              loading={isOpening}
              onClick={() =>
                void openPaymentPage({
                  site,
                  mode: 'change_plan',
                  returnTo: getCurrentReturnPath(),
                })
              }
            >
              Upgrade plan
              <ArrowUpRightIcon className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

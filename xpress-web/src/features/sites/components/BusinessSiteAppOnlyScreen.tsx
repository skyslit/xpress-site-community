import { AppStoreBadges } from '@/components/common/AppStoreBadges'
import { Button } from '@/components/ui/button'

type BusinessSiteAppOnlyScreenProps = {
  confirmLabel: string
  isPending?: boolean
  onConfirm: () => void
}

export const BusinessSiteAppOnlyScreen = ({
  confirmLabel,
  isPending = false,
  onConfirm,
}: BusinessSiteAppOnlyScreenProps) => (
  <div className="flex min-h-svh items-center justify-center bg-page-canvas p-6 dark:bg-background">
    <div className="w-full max-w-md space-y-4 rounded-xl border bg-popover p-6 text-popover-foreground shadow-elevated">
      <div className="flex flex-col items-center text-center">
        <span className="rounded-full bg-[#1E6BE5] px-4 py-2.5 text-xs font-bold tracking-wide text-white uppercase">
          Mobile app only
        </span>
        <h1 className="mt-4 text-2xl leading-8 font-normal">
          Business websites are managed
          <br />
          in the <span className="font-semibold">Xpress mobile app</span>
        </h1>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl bg-muted p-4">
          <p className="font-plex text-[0.9375rem] leading-5.5 text-foreground">
            This web dashboard is for Online Store / Ecommerce sites only. Business and informational
            websites are not supported here yet.
          </p>
        </div>
        <div className="rounded-xl bg-muted p-4">
          <p className="font-plex text-[0.9375rem] leading-5.5 text-foreground">
            To create or manage a business website, download the Xpress app from the App Store or
            Google Play.
          </p>
        </div>
        <AppStoreBadges className="pt-1" />
      </div>

      <Button className="w-full" size="lg" onClick={onConfirm} disabled={isPending}>
        {isPending ? 'Signing out…' : confirmLabel}
      </Button>
    </div>
  </div>
)

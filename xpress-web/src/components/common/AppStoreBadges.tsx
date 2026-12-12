import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const APP_STORE_BADGES = [
  {
    href: 'https://apps.apple.com/in/app/xpress-site/id6753136392',
    label: 'Download on the App Store',
    src: '/auth/app-store.png',
  },
  {
    href: 'https://play.google.com/store/apps/details?id=site.xpress.app&pcampaignid=web_share',
    label: 'Get it on Google Play',
    src: '/auth/google-play.png',
  },
] as const

type AppStoreBadgesProps = {
  className?: string
}

export const AppStoreBadges = ({ className }: AppStoreBadgesProps) => (
  <div className={cn('flex flex-wrap items-center justify-center gap-2.5 sm:gap-2', className)}>
    {APP_STORE_BADGES.map((badge) => (
      <Button key={badge.href} asChild variant="ghost" className="h-auto p-0 hover:bg-transparent">
        <a href={badge.href} target="_blank" rel="noopener noreferrer" aria-label={badge.label}>
          <img
            src={badge.src}
            alt=""
            width={120}
            height={36}
            className="h-10 w-auto sm:h-9"
          />
        </a>
      </Button>
    ))}
  </div>
)

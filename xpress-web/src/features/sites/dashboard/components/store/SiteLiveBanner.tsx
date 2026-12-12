import { Share2Icon } from 'lucide-react'
import { LottieSvg } from 'lottie-react'
import abstractGreen from '@/assets/images/abstract-green.png'
import budLeafAnimation from '@/assets/lotties/bud-leaf.json'
import { Button } from '@/components/ui/button'

type SiteLiveBannerProps = {
  storeUrl: string | null
  onShare: () => void
  temporarilyClosed: boolean
}

export const SiteLiveBanner = ({
  storeUrl,
  onShare,
  temporarilyClosed,
}: SiteLiveBannerProps) => (
  <div
    className="relative flex items-center gap-2 overflow-hidden rounded-[13px] bg-cover bg-center px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5 md:py-4"
    style={{ backgroundImage: `url(${abstractGreen})` }}
  >
    <LottieSvg
      src={budLeafAnimation}
      autoplay
      loop
      className="size-10 shrink-0 sm:size-14 lg:size-16"
      aria-hidden="true"
    />

    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 space-y-0.5">
        <p className="font-bricolage text-sm font-medium leading-snug text-black sm:text-base lg:whitespace-nowrap">
          {temporarilyClosed
            ? 'Your store is under maintenance'
            : 'Your site is live and running!'}
        </p>
        <p className="font-inter text-[11px] font-normal text-[#4B4B4B] sm:text-xs">
          {temporarilyClosed
            ? 'Customers see the maintenance page until you reopen. Share only with people who have the private password.'
            : 'Get more orders by sharing your amazing site'}
        </p>
      </div>

      <Button
        type="button"
        onClick={onShare}
        disabled={!storeUrl}
        className="h-auto w-fit shrink-0 self-start rounded-full bg-black px-3 py-1 font-inter text-xs font-semibold text-white hover:bg-black/90 sm:px-3.5 sm:py-1.5 lg:self-center"
      >
        <Share2Icon className="size-3.5" aria-hidden="true" />
        Share
      </Button>
    </div>
  </div>
)

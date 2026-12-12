import { useState } from 'react'
import instaAd from '@/assets/images/social/insta-ad.webp'
import linkImage from '@/assets/images/social/link-image.webp'
import metaVerified from '@/assets/images/social/meta-verified.webp'
import pistaGreenAbstract from '@/assets/images/social/pista-green-abstract.webp'
import placeOrder from '@/assets/images/social/place-order.webp'
import receivedOrder from '@/assets/images/social/recieved-order.webp'
import starIcon from '@/assets/images/social/star-icon.webp'
import { Button } from '@/components/ui/button'
import { InstagramMark } from './InstagramMark'

const BULLETS = [
  {
    medium: 'Send product links automatically',
    regular: ' when someone comments on your stories and reels',
  },
  {
    medium: 'See who buys your product',
    regular: ' after watching your Instagram posts & reels',
  },
  {
    medium: 'View detailed post analytics',
    regular: ' and take better business decisions',
  },
] as const

type ConnectInstagramProps = {
  onConnect: () => void | Promise<void>
}

const ConnectHero = () => (
  <div className="relative mx-auto aspect-square w-full max-w-[380px] lg:max-w-[440px]">
    <img
      src={pistaGreenAbstract}
      alt=""
      decoding="async"
      className="pointer-events-none absolute top-[4%] left-[2%] z-0 h-[92%] w-[94%] rotate-[8deg] object-contain opacity-90"
    />
    <div className="absolute top-[6%] left-[5%] z-[2] h-[88%] w-[88%]">
      <img
        src={linkImage}
        alt=""
        decoding="async"
        className="absolute top-[-10%] left-[18%] z-0 h-[28%] w-[48%] origin-center rotate-[5deg] object-contain"
      />
      <img
        src={instaAd}
        alt=""
        decoding="async"
        fetchPriority="high"
        className="absolute inset-0 z-[2] size-full object-contain"
      />
    </div>
    <img
      src={receivedOrder}
      alt=""
      decoding="async"
      className="absolute top-[62%] left-[4%] z-[3] h-[30%] w-[50%] object-contain"
    />
    <img
      src={placeOrder}
      alt=""
      decoding="async"
      className="absolute top-[58%] right-[2%] z-[3] h-[28%] w-[48%] object-contain"
    />
  </div>
)

/** Expo Social connect visuals, laid out for the dashboard (split on desktop, stacked on mobile). */
export const ConnectInstagram = ({ onConnect }: ConnectInstagramProps) => {
  const [connecting, setConnecting] = useState(false)

  const handleConnect = () => {
    setConnecting(true)
    void onConnect()
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center py-4 lg:py-8">
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12 xl:gap-16">
        <div className="flex justify-center lg:justify-end lg:pr-4">
          <ConnectHero />
        </div>

        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <h2 className="max-w-lg text-balance text-[1.75rem] leading-[1.2] tracking-[-0.03em] text-foreground sm:text-[2rem] lg:text-[2.125rem] lg:leading-[1.18]">
            <span className="font-bricolage font-semibold">Connect </span>
            <span className="font-plex font-normal text-muted-foreground">your </span>
            <span className="font-bricolage font-semibold">Instagram</span>
            <span className="font-plex font-normal text-muted-foreground"> &amp; </span>
            <span className="font-bricolage font-semibold">see which posts get you orders</span>
          </h2>

          <ul className="mt-6 flex w-full max-w-md flex-col gap-3.5 sm:mt-7 lg:max-w-lg">
            {BULLETS.map((bullet) => (
              <li key={bullet.medium} className="flex items-start gap-3 text-left">
                <img
                  src={starIcon}
                  alt=""
                  decoding="async"
                  className="mt-1 size-4 shrink-0 object-contain sm:size-[18px]"
                />
                <p className="font-plex text-sm leading-snug text-muted-foreground sm:text-[0.9375rem]">
                  <span className="font-medium text-foreground">{bullet.medium}</span>
                  {bullet.regular}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex w-full max-w-md flex-col items-stretch gap-3 sm:mt-9 lg:max-w-xs">
            <img
              src={metaVerified}
              alt="Meta verified partner"
              decoding="async"
              className="mx-auto h-7 w-auto max-w-[220px] object-contain lg:mx-0"
            />
            <Button
              type="button"
              variant="action"
              size="lg"
              loading={connecting}
              onClick={handleConnect}
              className="h-12 w-full gap-2 rounded-xl text-base font-semibold sm:h-[52px]"
            >
              {!connecting ? <InstagramMark className="size-5" /> : null}
              Connect Instagram
            </Button>
            <p className="text-center text-xs text-muted-foreground lg:text-left">
              Professional or creator account required. Disconnect anytime in settings.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

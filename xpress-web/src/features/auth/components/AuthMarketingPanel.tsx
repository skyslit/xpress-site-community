import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const SLIDE_DURATION_MS = 15_000

const SLIDES = [
  {
    id: 'create-store',
    tab: 'Create a store instantly',
    videoSrc: 'https://static.xpress.site/xpress-web/web-app-login.mp4',
    eyebrow: 'Your store goes live in seconds. ✅',
    headline: 'Upload product photos, set prices, and publish.',
    body: 'Create your store in just 3 steps, add products, and share your site to your customers!',
  },
  {
    id: 'accept-payments',
    tab: 'Accept Payments Online',
    videoSrc: 'https://static.xpress.site/xpress-web/web-app-payments%201.mp4',
    eyebrow: 'You are in control of your store. 📦',
    headline: 'Accept payments online & manage orders.',
    body: 'Track all your orders in one place and get paid through UPI, Credit/Debit Cards.',
  },
  {
    id: 'get-more-orders',
    tab: 'Get More Orders',
    videoSrc: 'https://static.xpress.site/xpress-web/web-app-instagram.mp4',
    eyebrow: 'Your Instagram + Your Website = 🔥',
    headline: 'Convert your Instagram followers to customers.',
    body: 'You can connect your Instagram to set-up Auto-DM Replies. Learn who purchased & who didn’t!',
  },
] as const

export const AuthMarketingPanel = () => {
  const [activeIndex, setActiveIndex] = useState(0)
  const slide = SLIDES[activeIndex]!

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setActiveIndex((index) => (index + 1) % SLIDES.length)
    }, SLIDE_DURATION_MS)

    return () => window.clearTimeout(timeout)
  }, [activeIndex])

  return (
    <aside className="relative flex min-h-0 flex-col overflow-hidden rounded-[38px] bg-black">
      <video
        key={activeIndex}
        className="absolute inset-0 size-full object-cover"
        src={slide.videoSrc}
        muted
        playsInline
        autoPlay
        loop
        preload="metadata"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent to-black" />

      <div className="relative z-10 flex flex-1 flex-col justify-end gap-10 px-8 pt-8 pb-9 xl:gap-12 xl:px-12 xl:pt-[35px] xl:pb-[40px]">
        <div className="space-y-4 text-white xl:space-y-5">
          <p className="max-w-[16rem] font-inter text-sm font-medium">{slide.eyebrow}</p>
          <h2 className="max-w-[23rem] font-jakarta text-[clamp(1.35rem,2.6vw,2.375rem)] leading-[1.12] font-bold tracking-[-0.04em]">
            {slide.headline}
          </h2>
          <p className="max-w-[22rem] font-inter text-sm font-normal leading-relaxed text-white/90">
            {slide.body}
          </p>
        </div>

        <nav
          aria-label="Product highlights"
          className="flex items-start gap-3 xl:justify-between xl:gap-4"
        >
          {SLIDES.map((item, index) => {
            const isActive = index === activeIndex
            return (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                onClick={() => setActiveIndex(index)}
                className="group h-auto min-w-0 flex-1 flex-col items-stretch gap-2 p-0 text-left hover:bg-transparent focus-visible:ring-white/50 xl:w-fit xl:flex-none"
                aria-current={isActive ? 'true' : undefined}
              >
                <span
                  className={cn(
                    'font-inter text-left text-[11px] leading-snug transition-colors xl:text-[12px]',
                    isActive
                      ? 'font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                      : 'font-medium text-white/65 group-hover:text-white/90',
                  )}
                >
                  {item.tab}
                </span>
                <span
                  className={cn(
                    'relative h-[2.5px] w-full overflow-hidden rounded-full',
                    isActive ? 'bg-white/30' : 'bg-white/20',
                  )}
                  aria-hidden="true"
                >
                  {isActive && (
                    <span
                      className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)]"
                      style={{
                        animation: `auth-tab-progress ${SLIDE_DURATION_MS}ms linear forwards`,
                      }}
                    />
                  )}
                </span>
              </Button>
            )
          })}
        </nav>
      </div>
    </aside>
  )
}

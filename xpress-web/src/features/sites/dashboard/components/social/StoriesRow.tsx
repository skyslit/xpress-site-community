import coffeeIcon from '@/assets/images/social/coffee.png'
import timerIcon from '@/assets/images/social/timer-icon.png'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatCompactMetric } from '../../lib/social/format-compact-metric'
import type { SocialFeedItem } from '../../lib/social/types'
import { RevenueMark } from './RevenueMark'

type StoriesRowProps = {
  stories: SocialFeedItem[]
  onStoryClick: (story: SocialFeedItem) => void
}

const formatRevenue = (amount: number) => amount.toLocaleString('en-IN')

export const StoriesRow = ({ stories, onStoryClick }: StoriesRowProps) => {
  if (stories.length === 0) {
    return (
      <div className="flex h-44 w-32 flex-col items-center justify-center gap-2.5 rounded-2xl border-4 border-white bg-[#F8F8F8] px-3 py-5 sm:h-48 sm:w-36">
        <img
          src={coffeeIcon}
          alt=""
          className="size-[50px] object-contain"
        />
        <p className="text-center font-plex text-[13px] leading-[18px] font-medium text-[#8A8A8A]">
          No active story in
          <br />
          your profile!
        </p>
      </div>
    )
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {stories.map((story) => {
        const unlinked = !story.tracker.linked
        return (
          <Button
            key={story.id}
            type="button"
            variant="ghost"
            onClick={() => onStoryClick(story)}
            className={cn(
              'group relative h-auto shrink-0 overflow-hidden p-0 text-left shadow-none',
              'hover:bg-transparent hover:text-inherit active:translate-y-0 dark:hover:bg-transparent',
              unlinked
                ? 'rounded-[14px] border-[3px] border-[#EB7F12] bg-white p-1'
                : 'rounded-[14px]',
            )}
          >
            <span
              className={cn(
                'relative block overflow-hidden',
                unlinked ? 'rounded-xl' : 'rounded-[14px]',
              )}
            >
              <img
                src={story.thumbnailUrl}
                alt=""
                className="h-44 w-32 object-cover transition-transform duration-200 group-hover:scale-[1.03] sm:h-48 sm:w-36"
              />
              <span
                className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/20"
                aria-hidden="true"
              />

              {unlinked ? (
                <>
                  <span className="absolute inset-0 bg-white/50" aria-hidden="true" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <img
                      src={timerIcon}
                      alt=""
                      className="size-9 object-contain sm:size-10"
                    />
                  </span>
                  <Button
                    asChild
                    size="xs"
                    className="pointer-events-none absolute right-1.5 bottom-1.5 left-1.5 h-6 rounded-full bg-[#086BEF] font-plex text-[10px] font-semibold text-white hover:bg-[#086BEF]"
                  >
                    <span>Link</span>
                  </Button>
                </>
              ) : (
                <>
                  <span
                    className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-black/15 to-black/90"
                    aria-hidden="true"
                  />
                  <span className="absolute top-1.5 left-1.5 z-[1] inline-flex items-center gap-0.5 rounded-xl bg-[rgba(11,29,5,0.72)] px-2 py-0.5">
                    <RevenueMark size="story" />
                    <span className="font-plex text-xs leading-none text-white">
                      {formatRevenue(story.tracker.revenue)}
                    </span>
                  </span>
                  <span className="absolute right-2 bottom-2 left-2 z-[1]">
                    <span className="block font-plex text-sm font-semibold leading-none text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]">
                      {formatCompactMetric(story.tracker.visitedLink)}
                    </span>
                    <span className="mt-0.5 block text-[10px] font-medium text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]">
                      Visited link
                    </span>
                    <span className="mt-1.5 block font-plex text-sm font-semibold leading-none text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]">
                      {formatCompactMetric(story.tracker.addedToCart)}
                    </span>
                    <span className="mt-0.5 block text-[10px] font-medium text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]">
                      Added to cart
                    </span>
                  </span>
                </>
              )}
            </span>
          </Button>
        )
      })}
    </div>
  )
}

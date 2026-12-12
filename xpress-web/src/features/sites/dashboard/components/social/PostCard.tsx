import { HeartIcon, MessageCircleIcon } from 'lucide-react'
import timerIcon from '@/assets/images/social/timer-icon.png'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatCompactMetric } from '../../lib/social/format-compact-metric'
import type { SocialFeedItem } from '../../lib/social/types'
import { RevenueMark } from './RevenueMark'

type PostCardProps = {
  post: SocialFeedItem
  onClick: () => void
}

const formatRevenue = (amount: number) => amount.toLocaleString('en-IN')

export const PostCard = ({ post, onClick }: PostCardProps) => {
  const { tracker } = post

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="ghost"
        onClick={onClick}
        className={cn(
          'group relative h-auto w-full overflow-hidden bg-muted p-0 text-left shadow-none',
          'hover:bg-muted hover:text-inherit active:translate-y-0 dark:hover:bg-muted',
          'aspect-[4/5] rounded-none md:rounded-xl',
        )}
      >
        <img
          src={post.thumbnailUrl}
          alt=""
          className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/20"
          aria-hidden="true"
        />

        {tracker.linked ? (
          <>
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-black/15 to-black/90"
              aria-hidden="true"
            />
            <div className="absolute top-2 left-2 z-1 inline-flex items-center gap-0.5 rounded-xl bg-[rgba(11,29,5,0.72)] px-2 py-1 md:px-2.5">
              <RevenueMark size="post" />
              <span className="font-plex text-sm leading-none text-white md:text-[15px]">
                {formatRevenue(tracker.revenue)}
              </span>
            </div>
            <div className="absolute right-2.5 bottom-3 left-3 z-1 md:bottom-3.5">
              <p className="font-plex text-base font-semibold leading-none text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)] md:text-xl">
                {formatCompactMetric(tracker.visitedLink)}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)] md:text-xs">
                Visited link
              </p>
              <p className="mt-1.5 font-plex text-base font-semibold leading-none text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)] md:mt-2 md:text-xl">
                {formatCompactMetric(tracker.addedToCart)}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)] md:text-xs">
                Added to cart
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="absolute inset-0 bg-white/50" aria-hidden="true" />
            <div className="absolute inset-0 flex items-center justify-center">
              <img
                src={timerIcon}
                alt=""
                className="size-9 object-contain md:size-[42px]"
              />
            </div>
            <Button
              asChild
              size="xs"
              className="pointer-events-none absolute right-3 bottom-2.5 left-3 h-7 rounded-full bg-[#086BEF] font-plex text-xs font-semibold text-white hover:bg-[#086BEF] md:right-4 md:left-4 md:h-8"
            >
              <span>Link</span>
            </Button>
          </>
        )}
      </Button>

      <div className="flex items-center gap-3 px-0.5 text-xs font-medium text-[#6B7280] max-md:px-2">
        <span className="inline-flex items-center gap-1">
          <HeartIcon className="size-3.5" strokeWidth={1.75} />
          {formatCompactMetric(post.likes)}
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageCircleIcon className="size-3.5" strokeWidth={1.75} />
          {formatCompactMetric(post.comments)}
        </span>
      </div>
    </div>
  )
}

type PostsGridProps = {
  posts: SocialFeedItem[]
  onPostClick: (post: SocialFeedItem) => void
}

export const PostsGrid = ({ posts, onPostClick }: PostsGridProps) => {
  if (posts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#F0F0F0] px-7 py-9 text-center">
        <p className="font-bricolage text-base font-semibold text-[#626262]">
          Your Instagram Feed is empty!
        </p>
        <p className="max-w-[280px] font-plex text-[15px] leading-snug text-[#8A8A8A]">
          Add posts and stories on your Instagram feed for you to show up here and link your
          products
        </p>
      </div>
    )
  }

  return (
    <div className="-mx-6 grid grid-cols-3 gap-x-[3px] gap-y-3.5 md:mx-0 md:grid-cols-2 md:gap-3 lg:grid-cols-3 xl:grid-cols-5">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} onClick={() => onPostClick(post)} />
      ))}
    </div>
  )
}

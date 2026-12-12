import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader2Icon, RefreshCwIcon } from 'lucide-react'
import { toast } from 'sonner'
import { siteSocialPath } from '@/app/router/paths'
import instagramLogo from '@/assets/images/social/instagram-logo.png'
import settingsIcon from '@/assets/images/social/settings-icon.png'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useIsInView } from '../../hooks/useIsInView'
import type { SocialFeedItem, SocialProfile } from '../../lib/social/types'
import { LinkProductsDialog } from './LinkProductsDialog'
import { PostsGrid } from './PostCard'
import { StoriesRow } from './StoriesRow'

type SocialProfileViewProps = {
  siteId: string
  profile: SocialProfile
  stories: SocialFeedItem[]
  posts: SocialFeedItem[]
  onLinkProducts: (item: SocialFeedItem, productIds: string[]) => Promise<void>
  linking: boolean
  hasNextPage: boolean
  isFetchingNextPage: boolean
  onLoadMore: () => void
  onRefresh: () => void
  refreshing: boolean
}

export const InstagramAccountChip = ({
  username,
  className,
}: {
  username: string
  className?: string
}) => {
  const openInstagram = () => {
    window.open(`https://instagram.com/${username}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={openInstagram}
      className={cn(
        'h-auto max-w-full gap-1 rounded-full border-[#D3D7E5] bg-white px-2 py-1 font-bricolage text-xs font-medium text-[#111827] shadow-none hover:bg-muted lg:gap-1.5 lg:px-2.5 lg:py-1.5 lg:text-[15px] dark:border-border dark:bg-background dark:text-foreground',
        className,
      )}
    >
      <img
        src={instagramLogo}
        alt=""
        className="size-3.5 shrink-0 object-contain lg:size-[18px]"
      />
      <span className="truncate">@{username}</span>
    </Button>
  )
}

const socialIconBtnClassName =
  'size-8 shrink-0 rounded-full border-[#D3D7E5] bg-white shadow-none hover:bg-muted lg:size-[38px] dark:border-border dark:bg-background'

export const SocialRefreshButton = ({
  onClick,
  refreshing,
  className,
}: {
  onClick: () => void
  refreshing: boolean
  className?: string
}) => (
  <Button
    type="button"
    variant="outline"
    size="icon-sm"
    onClick={onClick}
    disabled={refreshing}
    aria-label="Refresh feed"
    className={cn(socialIconBtnClassName, className)}
  >
    <RefreshCwIcon
      className={cn(
        'size-3.5 text-[#111827] lg:size-[17px]',
        refreshing && 'animate-spin',
      )}
      aria-hidden="true"
    />
  </Button>
)

export const SocialSettingsButton = ({ className }: { className?: string }) => {
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      onClick={() => navigate(siteSocialPath(slug, 'settings'))}
      aria-label="Social settings"
      className={cn(socialIconBtnClassName, className)}
    >
      <img
        src={settingsIcon}
        alt=""
        className="size-3.5 object-contain lg:size-[17px]"
      />
    </Button>
  )
}

export const SocialProfileView = ({
  siteId,
  profile,
  stories,
  posts,
  onLinkProducts,
  linking,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onRefresh,
  refreshing,
}: SocialProfileViewProps) => {
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const [linkTarget, setLinkTarget] = useState<SocialFeedItem | null>(null)
  const { ref: loadMoreRef, inView: loadMoreInView } = useIsInView<HTMLDivElement>(false)

  useEffect(() => {
    if (!loadMoreInView || !hasNextPage || isFetchingNextPage) return
    onLoadMore()
  }, [loadMoreInView, hasNextPage, isFetchingNextPage, onLoadMore])

  const handleMediaClick = (item: SocialFeedItem) => {
    if (!item.tracker.linked) {
      setLinkTarget(item)
      return
    }
    navigate(siteSocialPath(slug, `posts/${item.id}`), { state: { media: item } })
  }

  return (
    <div className="space-y-8">
      <div className="hidden items-center justify-between gap-3 lg:flex">
        <InstagramAccountChip username={profile.username} />
        <div className="flex shrink-0 items-center gap-2">
          <SocialRefreshButton onClick={onRefresh} refreshing={refreshing} />
          <SocialSettingsButton />
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="font-bricolage text-[22px] font-medium tracking-tight text-black dark:text-foreground">
          Active Stories
        </h2>
        <StoriesRow stories={stories} onStoryClick={handleMediaClick} />
      </section>

      <section className="space-y-3">
        <h2 className="font-bricolage text-[22px] font-medium tracking-tight text-black dark:text-foreground">
          Your Posts
        </h2>
        <PostsGrid posts={posts} onPostClick={handleMediaClick} />
        {hasNextPage ? (
          <div
            ref={loadMoreRef}
            className="flex items-center justify-center py-4"
            aria-hidden={!isFetchingNextPage}
          >
            {isFetchingNextPage ? (
              <Loader2Icon
                className="size-5 animate-spin text-muted-foreground"
                aria-label="Loading more posts"
              />
            ) : (
              <span className="sr-only">Scroll to load more posts</span>
            )}
          </div>
        ) : null}
      </section>

      <LinkProductsDialog
        open={linkTarget !== null}
        onOpenChange={(open) => {
          if (!open) setLinkTarget(null)
        }}
        siteId={siteId}
        mediaCaption={linkTarget?.caption}
        mediaThumbnail={linkTarget?.thumbnailUrl}
        productIds={linkTarget?.tracker.productIds ?? []}
        saving={linking}
        onSave={async (productIds) => {
          if (!linkTarget) return
          await onLinkProducts(linkTarget, productIds)
          if (productIds.length === 0) {
            toast.success('Products unlinked')
            return
          }
          toast.success(
            `${productIds.length} product${productIds.length === 1 ? '' : 's'} linked`,
            {
              action: {
                label: 'View insights',
                onClick: () =>
                  navigate(siteSocialPath(slug, `posts/${linkTarget.id}`), {
                    state: {
                      media: {
                        ...linkTarget,
                        tracker: { ...linkTarget.tracker, linked: true, productIds },
                      },
                    },
                  }),
              },
            },
          )
        }}
      />
    </div>
  )
}

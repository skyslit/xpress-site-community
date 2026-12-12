import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  BookmarkIcon,
  ChartNoAxesColumnIcon,
  CopyIcon,
  EyeIcon,
  HeartIcon,
  ImageIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SendIcon,
  SettingsIcon,
  UnlinkIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSocialPath } from '@/app/router/paths'
import cartIcon from '@/assets/images/social/cart-icon.png'
import clickGestureIcon from '@/assets/images/social/click-gesture-icon.png'
import dottedArrowIcon from '@/assets/images/social/dotted-arrow-icon.png'
import instagramLogo from '@/assets/images/social/instagram-logo.png'
import instagramReelsIcon from '@/assets/images/social/instagram-reels-icon.png'
import instagramStoryIcon from '@/assets/images/social/instagram-story-icon.png'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DEFAULT_TRIGGER_KEYWORDS } from '@/features/sites/api/instagram.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import { LinkProductsDialog } from '../../components/social/LinkProductsDialog'
import { ManageAutoDmDialog } from '../../components/social/ManageAutoDmDialog'
import { RequireSocialConnected } from '../../components/social/RequireSocialConnected'
import {
  useInstagramAccount,
  usePatchTrackerMutation,
  usePostInsights,
  useResolvedFeedMedia,
  useSetLinkedProductsMutation,
} from '../../hooks/useInstagram'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  formatCompactMetric,
  formatInr,
} from '../../lib/social/format-compact-metric'
import {
  emptyTrackerSummary,
  toTrackerPostType,
  type SocialFeedItem,
  type TrackerPostType,
} from '../../lib/social/types'

const formatIndianAmount = (amount: number) =>
  amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const trendViewsEngagementPhrase = (
  postType: TrackerPostType,
): { verb: string; yourMedia: string } => {
  if (postType === 'reel') return { verb: 'played', yourMedia: 'your reel' }
  if (postType === 'story') return { verb: 'viewed', yourMedia: 'your story' }
  return { verb: 'viewed', yourMedia: 'your post' }
}

const mediaTypeMeta = (item: SocialFeedItem) => {
  if (item.kind === 'story') {
    return { label: 'Story', icon: instagramStoryIcon }
  }
  if (item.mediaType === 'VIDEO') {
    return { label: 'Reel', icon: instagramReelsIcon }
  }
  // Matches Expo: Post / Carousel use the copy glyph (no dedicated asset).
  return {
    label: item.mediaType === 'CAROUSEL_ALBUM' ? 'Carousel' : 'Post',
    icon: null,
  }
}

/** Matches Expo MetricCell — icon + value (+ optional caption). */
const MetricCell = ({
  icon: Icon,
  value,
  caption,
}: {
  icon: typeof HeartIcon
  value: string
  caption?: string
}) => (
  <div className="flex flex-1 flex-col items-center gap-1">
    <Icon className="size-4 text-[#374151]" aria-hidden="true" strokeWidth={1.75} />
    <p className="font-inter text-xs font-medium text-black dark:text-foreground">
      {value}
    </p>
    {caption ? (
      <p className="font-inter text-[10px] font-medium text-[#6B7280]">{caption}</p>
    ) : null}
  </div>
)

const InstagramMetricsCard = ({
  postType,
  views,
  reach,
  impressions,
  likes,
  comments,
  shares,
  saves,
  totalInteractions,
  albumUnavailable,
}: {
  postType: TrackerPostType
  views: number | null
  reach: number | null
  impressions: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  saves: number | null
  totalInteractions: number | null
  albumUnavailable: boolean
}) => (
  <div className="rounded-[14px] border border-[#E5E7EB] bg-white px-3.5 py-3.5 dark:border-border dark:bg-background">
    <div className="flex flex-col items-center py-0.5">
      <EyeIcon className="size-5 text-black dark:text-foreground" aria-hidden="true" strokeWidth={1.5} />
      <p className="mt-1.5 font-inter text-base font-semibold text-black dark:text-foreground">
        {formatCompactMetric(views)} {postType === 'reel' ? 'plays' : 'views'}
      </p>
      <p className="mt-1 text-center font-inter text-[11px] text-[#6B7280]">
        Reach: {formatCompactMetric(reach)}
        {impressions != null ? (
          <> · Impressions {formatCompactMetric(impressions)}</>
        ) : null}
      </p>
      {albumUnavailable ? (
        <p className="mt-1.5 max-w-xs px-2 text-center font-inter text-[10px] text-[#9CA3AF]">
          Instagram doesn&apos;t expose album-level insights; only likes/comments
          may appear.
        </p>
      ) : null}
    </div>

    <div
      className="my-3 border-b border-dashed border-[#D1D5DB]"
      aria-hidden="true"
    />

    {postType === 'story' ? (
      <div className="flex items-start justify-between gap-1.5 px-0.5">
        <MetricCell
          icon={SendIcon}
          value={formatCompactMetric(shares)}
          caption="Shares"
        />
        <MetricCell
          icon={ChartNoAxesColumnIcon}
          value={formatCompactMetric(totalInteractions)}
          caption="Interactions"
        />
      </div>
    ) : (
      <div className="flex items-start justify-between gap-1.5 px-0.5">
        <MetricCell icon={HeartIcon} value={formatCompactMetric(likes)} />
        <MetricCell icon={MessageCircleIcon} value={formatCompactMetric(comments)} />
        <MetricCell icon={SendIcon} value={formatCompactMetric(shares)} />
        <MetricCell icon={BookmarkIcon} value={formatCompactMetric(saves)} />
      </div>
    )}
  </div>
)

const manageBtnClassName =
  'h-auto gap-1.5 rounded-full border-[#D1D5DB] bg-white px-3 py-1.5 font-inter text-[13px] font-semibold text-black shadow-none hover:bg-muted dark:border-border dark:bg-background dark:text-foreground'

/** Matches Expo KeywordChip — Instagram neon border when active. */
const KeywordChip = ({ label, active }: { label: string; active: boolean }) => {
  if (!active) {
    return (
      <span className="inline-flex rounded-2xl bg-[#E5E7EB] px-2.5 py-1 font-plex text-xs font-medium text-[#9CA3AF] opacity-70">
        {label}
      </span>
    )
  }

  return (
    <span className="relative inline-flex overflow-hidden rounded-[17px] p-[1.5px] shadow-[0_0_6px_rgba(193,53,132,0.45)]">
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 size-[140px] -translate-x-1/2 -translate-y-1/2 animate-spin"
        style={{
          animationDuration: '2.8s',
          background:
            'linear-gradient(to bottom right, #FEDA75, #F58529, #DD2A7B, #8134AF, #515BD4, #FEDA75)',
        }}
      />
      <span className="relative rounded-2xl bg-[#F3F4F6] px-2.5 py-1 font-plex text-xs font-medium text-[#374151]">
        {label}
      </span>
    </span>
  )
}

const PostInsightsSectionInner = () => {
  const { site, currencySymbol } = useSiteDashboardContext()
  const { slug = '', postId = '' } = useParams<{
    slug: string
    postId: string
  }>()
  const navigate = useNavigate()
  const siteId = site.siteId

  const accountQuery = useInstagramAccount(siteId)
  const profile = accountQuery.data
  const profileId = profile?.id ?? ''
  const resolvedMedia = useResolvedFeedMedia(siteId, profileId, postId)

  const insightsState = usePostInsights(
    siteId,
    profileId,
    postId,
    resolvedMedia
      ? toTrackerPostType(resolvedMedia.kind, resolvedMedia.mediaType)
      : undefined
  )
  const setLinkedMutation = useSetLinkedProductsMutation(siteId, profileId)
  const patchMutation = usePatchTrackerMutation(siteId, profileId)

  const [linkOpen, setLinkOpen] = useState(false)
  const [autoDmOpen, setAutoDmOpen] = useState(false)
  const [unlinkConfirm, setUnlinkConfirm] = useState(false)

  const tracker = insightsState.tracker
  const insights = insightsState.insights
  const insightsMediaType = insights?.mediaType || tracker?.postType || 'IMAGE'
  const isStory =
    resolvedMedia?.kind === 'story' ||
    String(insightsMediaType).toUpperCase() === 'STORY'

  const media: SocialFeedItem | null =
    resolvedMedia ??
    (postId && (tracker || insights)
      ? {
          id: postId,
          mediaType: insightsMediaType,
          mediaUrl: insights?.mediaUrl ?? '',
          thumbnailUrl: insights?.thumbnailUrl ?? insights?.mediaUrl ?? '',
          caption: insights?.caption ?? '',
          timestamp: insights?.timestamp ?? new Date().toISOString(),
          kind: isStory ? 'story' : 'post',
          likes: insights?.likes ?? 0,
          comments: insights?.comments ?? 0,
          tracker: emptyTrackerSummary(),
        }
      : null)

  usePageTitle(media ? `Insights · ${site.name}` : `Social · ${site.name}`)

  const linked = (tracker?.productIdsToLink?.length ?? 0) > 0
  const customKeywords = tracker?.customTriggerKeywords ?? []
  const linkedProducts = insightsState.linkedProducts
  const hasLinkedProducts = linkedProducts.length > 0

  const views = insights?.views ?? null
  const reach = insights?.reach ?? null
  const impressions = insights?.impressions ?? null
  const likes = insights?.likes ?? media?.likes ?? null
  const comments = insights?.comments ?? media?.comments ?? null
  const saves = insights?.saves ?? null
  const shares = insights?.shares ?? null
  const totalInteractions = insights?.totalInteractions ?? null
  const albumUnavailable = insights?.note === 'album_insights_unavailable'
  const revenue = tracker?.totalOrderValue ?? 0
  const ordersPlaced = tracker?.totalOrdersPlaced ?? 0
  const linkRequests = tracker?.linkRequests ?? 0
  const visitedLink = tracker?.uniqueVisits ?? 0
  const addedToCart = tracker?.uniqueCartInteractions ?? 0

  if (accountQuery.isPending || insightsState.isLoading) {
    return <ScreenLoader label="Loading insights" />
  }

  if (accountQuery.isError) {
    return (
      <ErrorState
        title="Couldn't load insights"
        description={apiErrorMessage(
          accountQuery.error,
          'Check your connection and try again.'
        )}
        onRetry={() => {
          void accountQuery.refetch()
          void insightsState.refetch()
        }}
      />
    )
  }

  if (!media && insightsState.isError) {
    return (
      <ErrorState
        title="Couldn't load insights"
        description={apiErrorMessage(
          insightsState.error,
          'Check your connection and try again.'
        )}
        onRetry={() => {
          void accountQuery.refetch()
          void insightsState.refetch()
        }}
      />
    )
  }

  if (!media) {
    return (
      <div className="page-width flex w-full flex-col space-y-6 pt-4 max-md:space-y-4 2xl:max-w-6xl">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <AppBreadcrumbs
            items={[
              { label: 'Social', href: siteSocialPath(slug) },
              { label: 'Insights' },
            ]}
          />
        </div>
        <div className="space-y-6 max-md:space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="font-bricolage text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                Post not found
              </h1>
              <p className="font-plex text-sm text-black max-lg:hidden dark:text-foreground">
                Open this post from your Social feed, or check that it still
                exists on Instagram.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(siteSocialPath(slug))}
          >
            Back to Social
          </Button>
        </div>
      </div>
    )
  }

  const postedLabel = new Date(media.timestamp).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const previewUrl = media.mediaUrl || media.thumbnailUrl
  const typeMeta = mediaTypeMeta(media)
  const postType = toTrackerPostType(media.kind, media.mediaType)
  const trendViewsLine = trendViewsEngagementPhrase(postType)
  const visitRate = tracker?.trendPercentages?.visitRate ?? '0%'
  const cartRate = tracker?.trendPercentages?.cartRate ?? '0%'

  return (
    <>
      <div className="page-width mb-[100px] flex w-full flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px] 2xl:max-w-6xl">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <AppBreadcrumbs
            items={[
              { label: 'Social', href: siteSocialPath(slug) },
              { label: 'Insights' },
            ]}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="size-8 shrink-0 rounded-full border-[#D1D5DB] bg-white shadow-none hover:bg-muted dark:border-border dark:bg-background"
                aria-label="More options"
              >
                <MoreHorizontalIcon className="size-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuItem
                disabled={!linked || setLinkedMutation.isPending}
                onClick={() => setUnlinkConfirm(true)}
              >
                <UnlinkIcon className="size-4" aria-hidden="true" />
                Unlink all products
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)] xl:gap-10">
          {/* Post preview column */}
          <aside className="mx-auto w-full max-w-[300px] space-y-3 xl:sticky xl:top-6 xl:mx-0">
            <div className="relative overflow-hidden rounded-2xl bg-[#E5E7EB] dark:bg-muted">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt=""
                  className="aspect-square w-full object-cover"
                />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center bg-[#D1D5DB]">
                  <ImageIcon className="size-10 text-[#9CA3AF]" aria-hidden="true" />
                </div>
              )}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-[40%] bg-linear-to-b from-black/75 via-black/35 to-transparent"
                aria-hidden="true"
              />
              <span className="absolute top-3 left-3 z-1 inline-flex items-center gap-1.5">
                {typeMeta.icon ? (
                  <img
                    src={typeMeta.icon}
                    alt=""
                    className="size-4 object-contain"
                  />
                ) : (
                  <CopyIcon className="size-3.5 text-white drop-shadow" aria-hidden="true" />
                )}
                <span className="font-inter text-sm font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.45)]">
                  {typeMeta.label}
                </span>
              </span>
            </div>

            {media.caption ? (
              <p className="line-clamp-2 text-center font-plex text-sm font-medium leading-snug text-black dark:text-foreground xl:text-left">
                {media.caption}
              </p>
            ) : null}

            <p className="text-center font-plex text-[13px] text-[#6B7280] xl:text-left">
              Posted on {postedLabel}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 xl:justify-start">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 rounded-full border-[#E5E7EB] bg-white px-4 font-inter text-xs font-semibold text-[#111827] shadow-none hover:bg-muted dark:border-border dark:bg-background dark:text-foreground"
                onClick={() =>
                  window.open(
                    insightsState.insights?.permalink ||
                      `https://instagram.com/${profile?.username ?? ''}`,
                    '_blank',
                    'noopener,noreferrer',
                  )
                }
              >
                <img
                  src={instagramLogo}
                  alt=""
                  className="size-3.5 object-contain"
                />
                Open in Instagram
              </Button>
            </div>

            <div className="hidden xl:block">
              <InstagramMetricsCard
                postType={postType}
                views={views}
                reach={reach}
                impressions={impressions}
                likes={likes}
                comments={comments}
                shares={shares}
                saves={saves}
                totalInteractions={totalInteractions}
                albumUnavailable={albumUnavailable}
              />
            </div>
          </aside>

          <div className="min-w-0 space-y-8">
              <section className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="min-w-0 flex-1 font-inter text-[15px] font-semibold text-black md:text-[17px] dark:text-foreground">
                    Connected Products ({linkedProducts.length})
                  </h2>
                  {hasLinkedProducts ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={manageBtnClassName}
                      onClick={() => setLinkOpen(true)}
                    >
                      <SettingsIcon
                        className="size-[15px] text-[#374151]"
                        aria-hidden="true"
                      />
                      Manage
                    </Button>
                  ) : null}
                </div>

                {hasLinkedProducts ? (
                  <div className="grid grid-cols-2 gap-1.5 md:flex md:flex-wrap">
                    {linkedProducts.map((product) => (
                      <div
                        key={product.id}
                        className="flex w-full items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white p-2 dark:border-border dark:bg-background md:w-[190px]"
                      >
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt=""
                            className="size-11 shrink-0 rounded-[9px] bg-[#F3F4F6] object-cover"
                          />
                        ) : (
                          <div className="flex size-11 shrink-0 items-center justify-center rounded-[9px] bg-[#F3F4F6] dark:bg-muted">
                            <ImageIcon
                              className="size-[18px] text-[#9CA3AF]"
                              aria-hidden="true"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-plex text-[13px] font-medium text-black dark:text-foreground">
                            {product.name}
                          </p>
                          <p className="mt-0.5 truncate font-inter text-xs text-[#6B7280]">
                            {formatInr(product.price, currencySymbol)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white p-1 shadow-[0_1px_4px_rgba(0,0,0,0.06)] dark:bg-background dark:shadow-none">
                    <div className="flex flex-col items-center rounded-xl border border-dashed border-[#407BFF] bg-[#C1E0FF2F] px-5 py-5">
                      <p className="mb-5 max-w-[260px] text-center font-inter text-[15px] leading-[22px] text-black dark:text-foreground">
                        You can enable Auto DM, track revenue from this post and
                        more by linking products
                      </p>
                      <Button
                        type="button"
                        variant="action"
                        onClick={() => setLinkOpen(true)}
                        className="h-auto gap-1.5 rounded-[28px] px-6 py-3.5 font-inter text-[15px] font-semibold shadow-none"
                      >
                        <PlusIcon className="size-[18px]" aria-hidden="true" />
                        Link Products
                      </Button>
                    </div>
                  </div>
                )}
              </section>

              <div
                className="border-b border-dashed border-[#bebebe]"
                aria-hidden="true"
              />

              <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2 md:gap-4">
                <div className="xl:hidden">
                  <InstagramMetricsCard
                    postType={postType}
                    views={views}
                    reach={reach}
                    impressions={impressions}
                    likes={likes}
                    comments={comments}
                    shares={shares}
                    saves={saves}
                    totalInteractions={totalInteractions}
                    albumUnavailable={albumUnavailable}
                  />
                </div>

                <div className="flex h-full flex-col rounded-[14px] border border-[#E5E7EB] bg-white p-[18px] dark:border-border dark:bg-background">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="min-w-0 font-plex text-[17px] text-black dark:text-foreground">
                      Auto DM:{' '}
                      <span className="font-semibold">
                        {hasLinkedProducts ? 'On' : 'Off'}
                      </span>
                    </p>
                    {hasLinkedProducts ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className={manageBtnClassName}
                        onClick={() => setAutoDmOpen(true)}
                      >
                        <SettingsIcon
                          className="size-[15px] text-[#374151]"
                          aria-hidden="true"
                        />
                        Manage
                      </Button>
                    ) : null}
                  </div>
                  <p className="mb-3 max-w-[260px] font-inter text-xs leading-[18px] text-[#6B7280]">
                    {hasLinkedProducts
                      ? 'Link to connected products will be automatically sent for the following word(s):'
                      : 'Connect products to automatically DM link for the following word(s):'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {DEFAULT_TRIGGER_KEYWORDS.map((word) => (
                      <KeywordChip
                        key={word}
                        label={`"${word}"`}
                        active={hasLinkedProducts}
                      />
                    ))}
                    {customKeywords.map((word) => (
                      <KeywordChip
                        key={word}
                        label={`"${word}"`}
                        active={hasLinkedProducts}
                      />
                    ))}
                  </div>
                </div>

                <div className="hidden min-h-[140px] items-center justify-center rounded-[14px] border border-[#E5E7EB] bg-white p-5 xl:flex dark:border-border dark:bg-background">
                  <div className="flex w-full max-w-md items-center justify-between gap-3 px-2 sm:gap-6">
                    <div className="flex flex-1 flex-col items-center gap-1.5">
                      <img
                        src={clickGestureIcon}
                        alt=""
                        className="size-8 object-contain"
                      />
                      <p className="mt-2 font-inter text-[22px] font-semibold tracking-tight text-black dark:text-foreground">
                        {formatCompactMetric(visitedLink)}
                      </p>
                      <p className="text-center font-inter text-xs text-[#696969]">
                        Visited product
                      </p>
                    </div>
                    <img
                      src={dottedArrowIcon}
                      alt=""
                      className="mb-8 size-7 shrink-0 object-contain opacity-80"
                    />
                    <div className="flex flex-1 flex-col items-center gap-1.5">
                      <img
                        src={cartIcon}
                        alt=""
                        className="size-8 object-contain"
                      />
                      <p className="mt-2 font-inter text-[22px] font-semibold tracking-tight text-black dark:text-foreground">
                        {formatCompactMetric(addedToCart)}
                      </p>
                      <p className="text-center font-inter text-xs text-[#696969]">
                        Added to cart
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2 lg:grid-cols-3 md:gap-4 xl:grid-cols-2">
                {/* Funnel: visited → cart (below xl) */}
                <div className="flex min-h-[140px] items-center justify-center rounded-[14px] border border-[#E5E7EB] bg-white p-5 xl:hidden dark:border-border dark:bg-background">
                  <div className="flex w-full max-w-md items-center justify-between gap-3 px-2 sm:gap-6">
                    <div className="flex flex-1 flex-col items-center gap-1.5">
                      <img
                        src={clickGestureIcon}
                        alt=""
                        className="size-8 object-contain"
                      />
                      <p className="mt-2 font-inter text-[22px] font-semibold tracking-tight text-black dark:text-foreground">
                        {formatCompactMetric(visitedLink)}
                      </p>
                      <p className="text-center font-inter text-xs text-[#696969]">
                        Visited product
                      </p>
                    </div>
                    <img
                      src={dottedArrowIcon}
                      alt=""
                      className="mb-8 size-7 shrink-0 object-contain opacity-80"
                    />
                    <div className="flex flex-1 flex-col items-center gap-1.5">
                      <img
                        src={cartIcon}
                        alt=""
                        className="size-8 object-contain"
                      />
                      <p className="mt-2 font-inter text-[22px] font-semibold tracking-tight text-black dark:text-foreground">
                        {formatCompactMetric(addedToCart)}
                      </p>
                      <p className="text-center font-inter text-xs text-[#696969]">
                        Added to cart
                      </p>
                    </div>
                  </div>
                </div>

                {/* Revenue + Orders */}
                <div className="flex min-h-[140px] items-stretch rounded-[14px] border border-[#E5E7EB] bg-white p-5 dark:border-border dark:bg-background">
                  <div className="flex flex-1 flex-col items-center justify-center px-2 py-1">
                    <div className="flex items-baseline justify-center">
                      <span className="mr-0.5 font-inter text-[22px] font-semibold text-[#319F17]">
                        {currencySymbol}
                      </span>
                      <span className="font-inter text-[22px] font-semibold tracking-tight text-black dark:text-foreground">
                        {formatIndianAmount(revenue)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-center font-inter text-xs text-[#696969]">
                      Revenue from this post
                    </p>
                  </div>
                  <div
                    className="mx-1 self-stretch border-l border-dashed border-[#D1D5DB] sm:mx-3"
                    aria-hidden="true"
                  />
                  <div className="flex flex-1 flex-col items-center justify-center px-2 py-1">
                    <p className="font-inter text-[22px] font-semibold tracking-tight text-black dark:text-foreground">
                      {formatCompactMetric(ordersPlaced)}
                    </p>
                    <p className="mt-1.5 text-center font-inter text-xs text-[#696969]">
                      Orders placed
                    </p>
                  </div>
                </div>

                {/* People DM'd */}
                <div className="flex min-h-[140px] flex-col items-center justify-center rounded-[14px] border border-[#E5E7EB] bg-white p-5 text-center dark:border-border dark:bg-background md:col-span-2 lg:col-span-1 xl:col-span-1">
                  <p className="font-inter text-[22px] font-semibold tracking-tight text-black dark:text-foreground">
                    {formatCompactMetric(linkRequests)}
                  </p>
                  <p className="mt-1.5 font-inter text-xs text-[#696969]">
                    People DM&apos;d for link
                  </p>
                  {linkRequests < 1 ? (
                    <p className="mt-1.5 font-inter text-[13px] font-medium text-[#8e8e8e]">
                      No activity yet
                    </p>
                  ) : null}
                </div>
              </div>

              <section className="space-y-3.5 pt-2">
                <h2 className="font-inter text-[15px] font-semibold text-black md:text-[17px] dark:text-foreground">
                  Trend Analysis
                </h2>
                <div className="space-y-2.5">
                  <div className="rounded-[14px] border border-[#E5E7EB] bg-white px-4 py-4 dark:border-border dark:bg-background">
                    <p className="font-inter text-sm leading-5 text-black dark:text-foreground">
                      <span className="font-semibold">
                        {formatCompactMetric(views)}
                      </span>{' '}
                      people{' '}
                      <span className="font-medium underline">
                        {trendViewsLine.verb}
                      </span>{' '}
                      {trendViewsLine.yourMedia}
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#E5E7EB] bg-white px-4 py-4 dark:border-border dark:bg-background">
                    <p className="font-inter text-sm leading-5 text-black dark:text-foreground">
                      <span className="font-semibold">
                        {formatCompactMetric(linkRequests)}
                      </span>{' '}
                      people{' '}
                      <span className="font-medium underline">requested link</span>
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#E5E7EB] bg-white px-4 py-4 dark:border-border dark:bg-background">
                    <p className="font-inter text-sm leading-5 text-black dark:text-foreground">
                      <span className="font-semibold">{visitRate}</span> who
                      requested link{' '}
                      <span className="font-medium underline">
                        visited the product
                      </span>
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#E5E7EB] bg-white px-4 py-4 dark:border-border dark:bg-background">
                    <p className="font-inter text-sm leading-5 text-black dark:text-foreground">
                      <span className="font-semibold">{cartRate}</span> who
                      visited the product{' '}
                      <span className="font-medium underline">
                        added a product to cart
                      </span>
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </div>
      </div>

      <LinkProductsDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        siteId={siteId}
        mediaCaption={media.caption}
        mediaThumbnail={media.thumbnailUrl}
        productIds={tracker?.productIdsToLink ?? []}
        saving={setLinkedMutation.isPending}
        onSave={async (nextIds) => {
          try {
            await setLinkedMutation.mutateAsync({
              postId: media.id,
              postType: toTrackerPostType(media.kind, media.mediaType),
              productIdsToLink: nextIds,
            })
            toast.success(
              nextIds.length === 0
                ? 'Products unlinked'
                : `${nextIds.length} product${nextIds.length === 1 ? '' : 's'} linked`
            )
          } catch (error) {
            toast.error(
              apiErrorMessage(error, 'Failed to update linked products')
            )
            throw error
          }
        }}
      />

      <ManageAutoDmDialog
        open={autoDmOpen}
        onOpenChange={setAutoDmOpen}
        customKeywords={customKeywords}
        saving={patchMutation.isPending}
        onSave={async (keywords) => {
          try {
            await patchMutation.mutateAsync({
              postId: media.id,
              customTriggerKeywords: keywords,
            })
          } catch (error) {
            toast.error(apiErrorMessage(error, 'Failed to save keywords'))
            throw error
          }
        }}
      />

      <ConfirmDialog
        open={unlinkConfirm}
        onOpenChange={setUnlinkConfirm}
        title="Unlink all products?"
        description="Products will be unlinked from this post. Tracking metrics are kept. You can link products again later."
        confirmLabel="Unlink"
        variant="destructive"
        onConfirm={() => {
          setLinkedMutation.mutate(
            {
              postId: media.id,
              postType: toTrackerPostType(media.kind, media.mediaType),
              productIdsToLink: [],
            },
            {
              onSuccess: () => {
                setUnlinkConfirm(false)
                toast.success('Products unlinked')
              },
              onError: (error) =>
                toast.error(
                  apiErrorMessage(error, 'Failed to unlink products')
                ),
            }
          )
        }}
      />
    </>
  )
}

const PostInsightsSection = () => (
  <RequireSocialConnected>
    <PostInsightsSectionInner />
  </RequireSocialConnected>
)

export default PostInsightsSection

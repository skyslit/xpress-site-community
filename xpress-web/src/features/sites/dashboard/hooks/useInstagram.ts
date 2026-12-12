import { useLocation } from 'react-router-dom'
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  disconnectInstagram,
  fetchInstagramMedia,
  fetchInstagramMediaInsights,
  fetchInstagramProfile,
  fetchInstagramStories,
  fetchPostTracker,
  fetchPostTrackersForIds,
  patchPostTracker,
  setLinkedProductsOnTrack,
} from '@/features/sites/api/instagram.api'
import type {
  FeedMediaItem,
  InstagramProfile,
  PostTracker,
} from '@/features/sites/api/instagram.schemas'
import { fetchCatalogProducts, fetchProductsByIds } from '@/features/sites/api/collections.api'
import type { CollectionProduct } from '@/features/sites/api/collections.schemas'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import {
  emptyTrackerSummary,
  type LinkedProduct,
  type SocialFeedItem,
  type SocialInsightsLocationState,
  type SocialTrackerSummary,
} from '../lib/social/types'

const toSummary = (tracker: PostTracker | null | undefined): SocialTrackerSummary => {
  if (!tracker) return emptyTrackerSummary()
  const productIds = tracker.productIdsToLink ?? []
  return {
    linked: productIds.length > 0,
    revenue: tracker.totalOrderValue ?? 0,
    visitedLink: tracker.uniqueVisits ?? 0,
    addedToCart: tracker.uniqueCartInteractions ?? 0,
    productIds,
  }
}

const toFeedItem = (
  item: FeedMediaItem,
  kind: 'story' | 'post',
  tracker: PostTracker | null | undefined,
): SocialFeedItem => ({
  id: item.id,
  mediaType: item.media_type ?? 'IMAGE',
  mediaUrl: item.media_url ?? item.thumbnail_url ?? '',
  thumbnailUrl: item.thumbnail_url ?? item.media_url ?? '',
  caption: item.caption ?? '',
  timestamp: item.timestamp ?? new Date().toISOString(),
  kind,
  likes: item.like_count ?? 0,
  comments: item.comments_count ?? 0,
  tracker: toSummary(tracker),
})

const toLinkedProduct = (p: CollectionProduct, siteId: string): LinkedProduct => ({
  id: p._id,
  name: p.name,
  price: p.price,
  imageUrl: getSiteAssetUrl(siteId, p.images?.[0]),
})

export const useInstagramAccount = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.instagram.profile(siteId ?? ''),
    queryFn: () => fetchInstagramProfile(siteId!),
    enabled: Boolean(siteId),
  })

type FeedPage = { data: FeedMediaItem[]; nextToken?: string | null }

export const useInstagramFeed = (
  siteId: string | undefined,
  profile: InstagramProfile | null | undefined,
) => {
  const profileId = profile?.id
  const enabled = Boolean(siteId && profileId)

  const storiesQuery = useQuery({
    queryKey: queryKeys.instagram.stories(siteId ?? '', profileId ?? ''),
    queryFn: () => fetchInstagramStories(siteId!, profileId!),
    enabled,
  })

  const mediaQuery = useInfiniteQuery({
    queryKey: queryKeys.instagram.media(siteId ?? '', profileId ?? ''),
    queryFn: ({ pageParam }) => fetchInstagramMedia(siteId!, profileId!, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextToken || undefined,
    enabled,
  })

  const mediaItems = mediaQuery.data?.pages.flatMap((page) => page.data) ?? []
  const mediaIds = [
    ...(storiesQuery.data?.data ?? []).map((m) => m.id),
    ...mediaItems.map((m) => m.id),
  ]

  const trackersQuery = useQuery({
    queryKey: [
      ...queryKeys.instagram.trackers(siteId ?? '', profileId ?? ''),
      mediaIds.join(','),
    ],
    queryFn: () => fetchPostTrackersForIds(siteId!, profileId!, mediaIds),
    enabled: enabled && mediaIds.length > 0,
    placeholderData: keepPreviousData,
  })

  const trackers = trackersQuery.data ?? {}

  return {
    stories: (storiesQuery.data?.data ?? []).map((item) =>
      toFeedItem(item, 'story', trackers[item.id]),
    ),
    posts: mediaItems.map((item) => toFeedItem(item, 'post', trackers[item.id])),
    isLoading:
      storiesQuery.isPending ||
      mediaQuery.isPending ||
      (mediaIds.length > 0 && trackersQuery.isPending),
    isRefreshing:
      (storiesQuery.isRefetching || mediaQuery.isRefetching || trackersQuery.isRefetching) &&
      !mediaQuery.isFetchingNextPage,
    isFetchingNextPage: mediaQuery.isFetchingNextPage,
    hasNextPage: Boolean(mediaQuery.hasNextPage),
    isError: storiesQuery.isError || mediaQuery.isError || trackersQuery.isError,
    error: storiesQuery.error || mediaQuery.error || trackersQuery.error,
    fetchNextPage: mediaQuery.fetchNextPage,
    refetch: async () => {
      await Promise.all([
        storiesQuery.refetch(),
        mediaQuery.refetch(),
        trackersQuery.refetch(),
      ])
    },
  }
}

/** Resolve one feed item from navigation state or React Query media/stories cache. */
export const useResolvedFeedMedia = (
  siteId: string | undefined,
  profileId: string | undefined,
  postId: string | undefined,
): SocialFeedItem | null => {
  const location = useLocation()
  const queryClient = useQueryClient()
  const fromState = (location.state as SocialInsightsLocationState | null)?.media

  if (fromState && fromState.id === postId) return fromState
  if (!siteId || !profileId || !postId) return null

  const stories = queryClient.getQueryData<FeedPage>(
    queryKeys.instagram.stories(siteId, profileId),
  )
  const mediaPages = queryClient.getQueryData<InfiniteData<FeedPage, string | undefined>>(
    queryKeys.instagram.media(siteId, profileId),
  )

  let tracker: PostTracker | undefined
  for (const [, data] of queryClient.getQueriesData<Record<string, PostTracker>>({
    queryKey: queryKeys.instagram.trackers(siteId, profileId),
  })) {
    if (data?.[postId]) {
      tracker = data[postId]
      break
    }
  }

  const storyHit = stories?.data?.find((m) => m.id === postId)
  if (storyHit) return toFeedItem(storyHit, 'story', tracker)

  const postHit = mediaPages?.pages.flatMap((page) => page.data).find((m) => m.id === postId)
  if (postHit) return toFeedItem(postHit, 'post', tracker)

  return null
}

export const usePostInsights = (
  siteId: string | undefined,
  profileId: string | undefined,
  postId: string | undefined,
  postType?: string,
) => {
  const trackerQuery = useQuery({
    queryKey: queryKeys.instagram.tracker(siteId ?? '', profileId ?? '', postId ?? ''),
    queryFn: () => fetchPostTracker(siteId!, profileId!, postId!),
    enabled: Boolean(siteId && profileId && postId),
  })

  const insightsQuery = useQuery({
    queryKey: queryKeys.instagram.insights(siteId ?? '', profileId ?? '', postId ?? ''),
    queryFn: () =>
      fetchInstagramMediaInsights({
        siteId: siteId!,
        profileId: profileId!,
        mediaId: postId!,
        postType,
      }),
    enabled: Boolean(siteId && profileId && postId),
  })

  const productIds = trackerQuery.data?.productIdsToLink ?? []
  const productsQuery = useQuery({
    queryKey: queryKeys.instagram.linkedProducts(siteId ?? '', productIds.join(',')),
    queryFn: () => fetchProductsByIds(siteId!, productIds),
    enabled: Boolean(siteId && productIds.length > 0),
  })

  return {
    tracker: trackerQuery.data,
    insights: insightsQuery.data,
    linkedProducts: (productsQuery.data ?? []).map((p) => toLinkedProduct(p, siteId ?? '')),
    isLoading: trackerQuery.isLoading || insightsQuery.isLoading,
    isError: trackerQuery.isError || insightsQuery.isError,
    error: trackerQuery.error || insightsQuery.error,
    refetch: async () => {
      await Promise.all([trackerQuery.refetch(), insightsQuery.refetch(), productsQuery.refetch()])
    },
  }
}

export const useLinkedProductsByIds = (
  siteId: string | undefined,
  productIds: string[],
  enabled: boolean,
) =>
  useQuery({
    queryKey: queryKeys.instagram.linkedProducts(siteId ?? '', productIds.join(',')),
    queryFn: async () => (await fetchProductsByIds(siteId!, productIds)).map((p) => toLinkedProduct(p, siteId!)),
    enabled: Boolean(siteId && enabled && productIds.length > 0),
  })

export const useInstagramCatalogProducts = (
  siteId: string | undefined,
  search: string,
  enabled: boolean,
) =>
  useQuery({
    queryKey: queryKeys.instagram.catalogProducts(siteId ?? '', search),
    queryFn: () =>
      fetchCatalogProducts(siteId!, { page: 1, limit: 50, search: search || undefined }),
    enabled: Boolean(siteId && enabled),
  })

const invalidateTrackQueries = async (
  queryClient: ReturnType<typeof useQueryClient>,
  siteId: string,
  profileId: string,
  postId?: string,
) => {
  await queryClient.invalidateQueries({
    queryKey: queryKeys.instagram.trackers(siteId, profileId),
  })
  if (postId) {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.instagram.tracker(siteId, profileId, postId),
    })
  }
}

export const useDisconnectInstagram = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (profileId: string) => disconnectInstagram(siteId, profileId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['instagram', siteId] })
    },
  })
}

export const useSetLinkedProductsMutation = (siteId: string, profileId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (opts: {
      postId: string
      postType?: string
      productIdsToLink: string[]
    }) =>
      setLinkedProductsOnTrack({
        siteId,
        profileId,
        postId: opts.postId,
        postType: opts.postType,
        productIdsToLink: opts.productIdsToLink,
      }),
    onSuccess: async (_data, vars) => {
      await invalidateTrackQueries(queryClient, siteId, profileId, vars.postId)
    },
  })
}

export const usePatchTrackerMutation = (siteId: string, profileId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (opts: {
      postId: string
      enabled?: boolean
      customTriggerKeywords?: string[]
    }) =>
      patchPostTracker({
        siteId,
        profileId,
        postId: opts.postId,
        enabled: opts.enabled,
        customTriggerKeywords: opts.customTriggerKeywords,
      }),
    onSuccess: async (_data, vars) => {
      await invalidateTrackQueries(queryClient, siteId, profileId, vars.postId)
    },
  })
}

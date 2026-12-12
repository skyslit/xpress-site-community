import { client } from '@/lib/http/client'
import { ApiError } from '@/lib/http/errors'
import {
  feedPageResponseSchema,
  instagramProfileResponseSchema,
  mediaInsightsSchema,
  patchTrackerResponseSchema,
  postTrackerResponseSchema,
  postTrackersBatchResponseSchema,
  successResponseSchema,
  type InstagramProfile,
  type MediaInsights,
  type PostTracker,
} from './instagram.schemas'

export const fetchInstagramProfile = async (
  siteId: string,
): Promise<InstagramProfile | null> => {
  try {
    const { data } = await client.get('/instagram/profiles', { params: { siteId } })
    return instagramProfileResponseSchema.parse(data).profile
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export const disconnectInstagram = async (siteId: string, profileId: string) => {
  const { data } = await client.post('/instagram/disconnect', { siteId, profileId })
  return successResponseSchema.parse(data)
}

export const fetchInstagramStories = async (
  siteId: string,
  profileId: string,
  nextToken?: string | null,
) => {
  const { data } = await client.get('/instagram/profiles/stories', {
    params: { siteId, profileId, nextToken: nextToken || undefined },
  })
  return feedPageResponseSchema.parse(data)
}

export const fetchInstagramMedia = async (
  siteId: string,
  profileId: string,
  nextToken?: string | null,
) => {
  const { data } = await client.get('/instagram/profiles/media', {
    params: { siteId, profileId, nextToken: nextToken || undefined },
  })
  return feedPageResponseSchema.parse(data)
}

export const fetchInstagramMediaInsights = async (opts: {
  siteId: string
  profileId: string
  mediaId: string
  postType?: string
}): Promise<MediaInsights> => {
  const { data } = await client.get('/instagram/profiles/media/insights', {
    params: {
      siteId: opts.siteId,
      profileId: opts.profileId,
      mediaId: opts.mediaId,
      postType: opts.postType || undefined,
    },
  })
  return mediaInsightsSchema.parse(data)
}

export const fetchPostTracker = async (
  siteId: string,
  profileId: string,
  postId: string,
): Promise<PostTracker | null> => {
  try {
    const { data } = await client.get('/instagram/profiles/track', {
      params: { siteId, profileId, postId },
    })
    return postTrackerResponseSchema.parse(data).tracker
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export const fetchPostTrackersForIds = async (
  siteId: string,
  profileId: string,
  postIds: string[],
): Promise<Record<string, PostTracker>> => {
  const unique = [...new Set(postIds.filter(Boolean))]
  if (unique.length === 0) return {}

  const trackers: Record<string, PostTracker> = {}
  const chunkSize = 100
  for (let i = 0; i < unique.length; i += chunkSize) {
    const { data } = await client.post('/instagram/profiles/track/batch', {
      siteId,
      profileId,
      postIds: unique.slice(i, i + chunkSize),
    })
    Object.assign(trackers, postTrackersBatchResponseSchema.parse(data).trackers)
  }
  return trackers
}

export const setLinkedProductsOnTrack = async (opts: {
  siteId: string
  profileId: string
  postId: string
  postType?: string
  productIdsToLink: string[]
}) => {
  const { data } = await client.post('/instagram/profiles/track', {
    siteId: opts.siteId,
    profileId: opts.profileId,
    postId: opts.postId,
    postType: opts.postType,
    productIdsToLink: opts.productIdsToLink,
    replace: true,
  })
  return successResponseSchema.parse(data)
}

export const patchPostTracker = async (opts: {
  siteId: string
  profileId: string
  postId: string
  enabled?: boolean
  customTriggerKeywords?: string[]
}) => {
  const { data } = await client.patch('/instagram/profiles/track', {
    siteId: opts.siteId,
    profileId: opts.profileId,
    postId: opts.postId,
    enabled: opts.enabled,
    customTriggerKeywords: opts.customTriggerKeywords,
  })
  return patchTrackerResponseSchema.parse(data)
}

import { z } from 'zod'

export const instagramProfileSchema = z.object({
  id: z.string(),
  user_id: z.union([z.string(), z.number()]).transform(String),
  username: z.string(),
  name: z.string().optional().default(''),
  account_type: z.string().optional().default(''),
  profile_picture_url: z.string().optional().default(''),
  followers_count: z.number().optional().default(0),
  follows_count: z.number().optional().default(0),
  media_count: z.number().optional().default(0),
})

export const instagramProfileResponseSchema = z.object({
  profile: instagramProfileSchema,
})

export const feedMediaItemSchema = z.object({
  id: z.string(),
  caption: z.string().optional().nullable(),
  media_type: z.string().optional().nullable(),
  media_url: z.string().optional().nullable(),
  thumbnail_url: z.string().optional().nullable(),
  timestamp: z.string().optional().nullable(),
  username: z.string().optional().nullable(),
  like_count: z.number().optional().nullable(),
  comments_count: z.number().optional().nullable(),
})

export const feedPageResponseSchema = z.object({
  data: z.array(feedMediaItemSchema).default([]),
  nextToken: z.string().optional().nullable(),
})

export const trackerTrendSchema = z.object({
  visitRate: z.string().default('0%'),
  cartRate: z.string().default('0%'),
  orderRate: z.string().default('0%'),
})

export const postTrackerSchema = z.object({
  enabled: z.boolean().optional().default(true),
  productIdsToLink: z.array(z.string()).optional().default([]),
  postType: z.string().optional().nullable(),
  customTriggerKeywords: z.array(z.string()).optional().default([]),
  linkRequests: z.number().optional().default(0),
  uniqueVisits: z.number().optional().default(0),
  uniqueCartInteractions: z.number().optional().default(0),
  totalOrdersPlaced: z.number().optional().default(0),
  totalOrderValue: z.number().optional().default(0),
  trendPercentages: trackerTrendSchema.optional(),
  createdAt: z.union([z.string(), z.date()]).optional().nullable(),
  updatedAt: z.union([z.string(), z.date()]).optional().nullable(),
})

export const postTrackerResponseSchema = z.object({
  tracker: postTrackerSchema,
})

export const postTrackersBatchResponseSchema = z.object({
  trackers: z.record(z.string(), postTrackerSchema).default({}),
})

export const mediaInsightsSchema = z.object({
  views: z.number().nullable().optional(),
  reach: z.number().nullable().optional(),
  impressions: z.number().nullable().optional(),
  likes: z.number().nullable().optional(),
  comments: z.number().nullable().optional(),
  saves: z.number().nullable().optional(),
  shares: z.number().nullable().optional(),
  totalInteractions: z.number().nullable().optional(),
  permalink: z.string().nullable().optional(),
  mediaUrl: z.string().nullable().optional(),
  thumbnailUrl: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
  timestamp: z.string().nullable().optional(),
  mediaType: z.string().nullable().optional(),
  note: z.string().optional(),
})

export const successResponseSchema = z.object({
  success: z.literal(true),
})

export const patchTrackerResponseSchema = z.object({
  success: z.literal(true),
  enabled: z.boolean().optional(),
  customTriggerKeywords: z.array(z.string()).optional(),
})

export type InstagramProfile = z.infer<typeof instagramProfileSchema>
export type FeedMediaItem = z.infer<typeof feedMediaItemSchema>
export type PostTracker = z.infer<typeof postTrackerSchema>
export type MediaInsights = z.infer<typeof mediaInsightsSchema>

export const DEFAULT_TRIGGER_KEYWORDS = ['link', 'price'] as const
export const MAX_LINKED_PRODUCTS = 8
export const MAX_CUSTOM_KEYWORDS = 3

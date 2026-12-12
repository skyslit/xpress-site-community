import { DEFAULT_TRIGGER_KEYWORDS } from '@/features/sites/api/instagram.schemas'

export type SocialMediaType = 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM' | string

/** Canonical tracker postType stored/sent to API (Expo parity). */
export type TrackerPostType = 'post' | 'reel' | 'story'

export const toTrackerPostType = (
  kind: 'story' | 'post',
  mediaType?: string,
): TrackerPostType => {
  if (kind === 'story') return 'story'
  if (mediaType === 'VIDEO') return 'reel'
  return 'post'
}

export type SocialProfile = {
  profileId: string
  username: string
  name: string
  profilePictureUrl: string
  followersCount: number
  followsCount: number
}

export type LinkedProduct = {
  id: string
  name: string
  price: number
  imageUrl: string
}

/** Feed-card tracker fields (insights page uses the API tracker + insights payloads). */
export type SocialTrackerSummary = {
  linked: boolean
  revenue: number
  visitedLink: number
  addedToCart: number
  productIds: string[]
}

export type SocialFeedItem = {
  id: string
  mediaType: SocialMediaType
  mediaUrl: string
  thumbnailUrl: string
  caption: string
  timestamp: string
  kind: 'story' | 'post'
  likes: number
  comments: number
  tracker: SocialTrackerSummary
}

export type SocialInsightsLocationState = {
  media?: SocialFeedItem
}

export const triggerKeywordsFor = (customKeywords: string[]) => [
  ...DEFAULT_TRIGGER_KEYWORDS,
  ...customKeywords,
]

export const emptyTrackerSummary = (): SocialTrackerSummary => ({
  linked: false,
  revenue: 0,
  visitedLink: 0,
  addedToCart: 0,
  productIds: [],
})

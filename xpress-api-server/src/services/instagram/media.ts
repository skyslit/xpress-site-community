import { getDb } from '../../db'
import { InstagramError, instagramAccountFilter } from './account-filter'

async function resolveAccountToken(siteId: string, profileId: string): Promise<string> {
  const socialAccount = await getDb()
    .collection('connected-accounts')
    .findOne(instagramAccountFilter(siteId, profileId))

  const token = socialAccount?.data?.longLivedToken?.access_token as string | undefined
  if (!token) {
    throw new InstagramError('Social account not found', 404)
  }
  return token
}

type GraphMediaPage = {
  data?: unknown[]
  paging?: { cursors?: { after?: string } }
  error?: { message?: string; type?: string }
}

async function fetchMediaPage(url: string): Promise<{ data: unknown[]; nextToken?: string }> {
  const res = await fetch(url)
  const mediaData = (await res.json()) as GraphMediaPage
  if (mediaData?.error) {
    throw new InstagramError(
      mediaData.error.message || 'Instagram media request failed',
      mediaData.error.type === 'OAuthException' ? 401 : 502,
    )
  }
  if (!res.ok) {
    throw new InstagramError('Instagram media request failed', 502)
  }
  return {
    data: mediaData?.data || [],
    nextToken: mediaData?.paging?.cursors?.after,
  }
}

export async function listInstagramMedia(opts: {
  siteId: string
  profileId: string
  nextToken?: string | null
}) {
  const token = await resolveAccountToken(opts.siteId, opts.profileId)
  let url = `https://graph.instagram.com/v24.0/${opts.profileId}/media?limit=10&fields=id,caption,media_type,media_url,thumbnail_url,timestamp,username,like_count,comments_count&access_token=${token}`
  if (opts.nextToken) url += `&after=${opts.nextToken}`
  return fetchMediaPage(url)
}

export async function listInstagramStories(opts: {
  siteId: string
  profileId: string
  nextToken?: string | null
}) {
  const token = await resolveAccountToken(opts.siteId, opts.profileId)
  let url = `https://graph.instagram.com/v24.0/${opts.profileId}/stories?fields=id,media_type,media_url,thumbnail_url,timestamp,username&access_token=${token}`
  if (opts.nextToken) url += `&after=${opts.nextToken}`
  return fetchMediaPage(url)
}

import { getDb } from '../../db'
import { InstagramError, instagramAccountFilter, instagramSiteFilter } from './account-filter'

export type InstagramProfile = {
  id: string
  user_id: string
  username: string
  name: string
  account_type: string
  profile_picture_url: string
  followers_count: number
  follows_count: number
  media_count: number
}

async function getMe(
  siteId: string,
  accessToken: string,
): Promise<InstagramProfile | null> {
  const res = await fetch(
    `https://graph.instagram.com/v24.0/me?fields=id,user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count&access_token=${accessToken}`,
  )
  const data = (await res.json()) as InstagramProfile & {
    error?: { type?: string }
  }
  if (data?.error?.type === 'OAuthException') {
    await getDb()
      .collection('connected-accounts')
      .updateOne(instagramSiteFilter(siteId), { $set: { isActive: false } })
    return null
  }
  if (!data?.id) return null
  return data
}

export async function getInstagramProfile(siteId: string): Promise<InstagramProfile> {
  const profile = await getDb()
    .collection('connected-accounts')
    .findOne(instagramSiteFilter(siteId))

  if (!profile) {
    throw new InstagramError('Profile not found', 404)
  }

  const accessToken = profile.data?.longLivedToken?.access_token as string | undefined
  if (accessToken) {
    const me = await getMe(siteId, accessToken)
    if (me) return me
  }

  throw new InstagramError('Profile not found', 404)
}

async function unsubscribeWebhook(accessToken: string, userId: string) {
  const url = `https://graph.instagram.com/v23.0/${userId}/subscribed_apps?subscribed_fields=messages,comments,mentions&access_token=${accessToken}`
  const response = await fetch(url, { method: 'DELETE' })
  if (!response.ok) {
    throw new Error(`Failed to unsubscribe webhook: ${response.statusText}`)
  }
  return response.json()
}

/** Disconnect by Graph `profile.id` (Expo/web) via the same filter as media/track. */
export async function disconnectInstagram(siteId: string, profileId: string) {
  const filter = instagramAccountFilter(siteId, profileId)
  const connectedAccount = await getDb().collection('connected-accounts').findOne(filter)
  if (!connectedAccount) {
    throw new InstagramError('Connected account not found', 404)
  }

  try {
    await unsubscribeWebhook(
      connectedAccount.data.longLivedToken.access_token,
      connectedAccount.instagramUserId,
    )
  } catch (error: unknown) {
    console.error('Error unsubscribing webhook:', error)
    await getDb()
      .collection('failed-webhook-unsubscribes')
      .insertOne({
        siteId,
        profileId,
        error: error instanceof Error ? error.message : String(error),
        createdAt: new Date(),
      })
  }

  await getDb().collection('connected-accounts').deleteOne({ _id: connectedAccount._id })
  return { success: true as const }
}

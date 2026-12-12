import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { DEFAULT_SOCIAL_SETTINGS } from './defaults'

export class SocialSettingsError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'SocialSettingsError'
  }
}

function normalizeStringList(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === 'string')) return null
  const result = value.map((item) => item.trim()).filter(Boolean)
  return result.length > 0 ? result : null
}

function assertSiteId(siteId: string) {
  if (!ObjectId.isValid(siteId)) {
    throw new SocialSettingsError('Invalid siteId format', 400)
  }
}

export async function getSocialSettings(siteId: string) {
  assertSiteId(siteId)
  const storeSettings = await getDb().collection('store-settings').findOne({ siteId })
  if (!storeSettings?.socialSettings) {
    return { socialSettings: null }
  }
  return { socialSettings: storeSettings.socialSettings }
}

export async function putSocialSettings(
  siteId: string,
  socialSettings: { autoReplyDms?: unknown; autoReplyComments?: unknown },
) {
  assertSiteId(siteId)

  const autoReplyDms = normalizeStringList(socialSettings.autoReplyDms)
  const autoReplyComments = normalizeStringList(socialSettings.autoReplyComments)

  if (!autoReplyDms) {
    throw new SocialSettingsError('At least one auto reply DM is required', 400)
  }
  if (!autoReplyComments) {
    throw new SocialSettingsError('At least one auto reply comment is required', 400)
  }

  const result = await getDb()
    .collection('store-settings')
    .updateOne(
      { siteId },
      {
        $set: {
          siteId,
          socialSettings: { autoReplyDms, autoReplyComments },
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    )

  return { success: true as const }
}

export function getSocialSettingsDefaults() {
  return {
    defaults: DEFAULT_SOCIAL_SETTINGS,
    randomChoices: true,
  }
}

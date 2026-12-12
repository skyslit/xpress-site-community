/** Resolves connected Instagram account by Graph `profile.id` (Expo/web). */
export function instagramAccountFilter(siteId: string, profileId: string) {
  return { type: 'instagram', siteId, isActive: true, 'data.id': profileId }
}

export function instagramSiteFilter(siteId: string) {
  return { type: 'instagram', siteId, isActive: true }
}

export class InstagramError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'InstagramError'
  }
}

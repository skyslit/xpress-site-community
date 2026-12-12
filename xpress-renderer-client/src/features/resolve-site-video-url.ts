/**
 * Site-video playback helpers.
 *
 * Two tiers today (480p / 720p). To add 1080p later: extend SiteVideoQuality +
 * SiteVideoSources keys, update the quality order / preferSiteVideoQuality,
 * encode in worker/API. Call sites stay the same.
 */

export type SiteVideoQuality = '480p' | '720p'

export type SiteVideoSources = {
  '480p': string | null
  '720p': string | null
  '480p-muted': string | null
  '720p-muted': string | null
  originalUrl?: string | null
}

/**
 * Pick a site-video CDN URL by muted flag + preferred quality.
 * Same-mute family first; if muted is missing, fall through to unmuted / original.
 */
export function resolveSiteVideoUrl({
  sources,
  muted = false,
  quality = '480p',
}: {
  sources: SiteVideoSources
  muted?: boolean
  quality?: SiteVideoQuality
}): string | null {
  const order: SiteVideoQuality[] =
    quality === '720p' ? ['720p', '480p'] : ['480p', '720p']

  const pick = (wantMuted: boolean): string | null => {
    for (const q of order) {
      const url = wantMuted ? sources[`${q}-muted`] : sources[q]
      if (url) return url
    }
    return null
  }

  return pick(muted) ?? (muted ? pick(false) : null) ?? sources.originalUrl ?? null
}

/** Device preference: mobile → 480p, tablet/desktop → 720p. */
export function preferSiteVideoQuality(): SiteVideoQuality {
  return window.innerWidth >= 768 ? '720p' : '480p'
}

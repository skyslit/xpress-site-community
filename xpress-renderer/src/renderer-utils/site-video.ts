import { ObjectId } from 'mongodb'
import { getDb } from '../db'
import { getRendererAssetBaseUrl } from './get-asset-url'

/** Keys must match renderer-client SiteVideoSources + worker rendition names. */
export type SiteVideoSources = {
    '480p': string | null
    '720p': string | null
    '480p-muted': string | null
    '720p-muted': string | null
    originalUrl?: string | null
}

export type SiteVideoForRender = {
    videoId: string
    thumbnailUrl: string | null
    sources: SiteVideoSources
}

/** Same public asset host as getAssetUrl. */
export function videoCdnUrl(key: string | null | undefined): string | null {
    if (!key) return null
    return `${getRendererAssetBaseUrl()}/${key}`
}

/**
 * Listing/card thumb without a videos DB join.
 * Path matches worker output: `{siteId}/videos/{videoId}/thumb.jpg`.
 */
export function videoThumbnailCdnUrl(siteId: string, videoId: string): string | null {
    if (!siteId || !videoId) return null
    return videoCdnUrl(`${siteId}/videos/${videoId}/thumb.jpg`)
}

export function hasPlayableSiteVideoUrl(sources: SiteVideoSources): boolean {
    return Boolean(
        sources['480p'] ||
            sources['720p'] ||
            sources['480p-muted'] ||
            sources['720p-muted'] ||
            sources.originalUrl,
    )
}

export async function loadSiteVideosByIds(
    siteId: string,
    videoIds: string[],
): Promise<Map<string, any>> {
    const unique = [...new Set(videoIds.filter((id) => id && ObjectId.isValid(id)))]
    const map = new Map<string, any>()
    if (unique.length === 0 || !siteId) return map

    const docs = await getDb()
        .collection('videos')
        .find({
            siteId: String(siteId),
            _id: { $in: unique.map((id) => ObjectId.createFromHexString(id)) },
            status: 'ready',
        })
        .toArray()

    for (const doc of docs) {
        map.set(String(doc._id), doc)
    }
    return map
}

export function mapVideoDocToSources(doc: any): SiteVideoSources {
    const renditions = doc?.renditions || {}
    return {
        '480p': videoCdnUrl(renditions['480p']?.key),
        '720p': videoCdnUrl(renditions['720p']?.key),
        '480p-muted': videoCdnUrl(renditions['480p-muted']?.key),
        '720p-muted': videoCdnUrl(renditions['720p-muted']?.key),
        originalUrl: videoCdnUrl(doc?.originalKey),
    }
}

/** Batch-hydrate many videoIds; missing/not-ready omitted from the map. */
export async function resolveSiteVideosForRender(
    siteId: string,
    videoIds: Array<string | null | undefined>,
): Promise<Map<string, SiteVideoForRender>> {
    const ids = videoIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
    const videosById = await loadSiteVideosByIds(siteId, ids)
    const out = new Map<string, SiteVideoForRender>()
    for (const id of ids) {
        const doc = videosById.get(id)
        if (!doc) continue
        const sources = mapVideoDocToSources(doc)
        if (!hasPlayableSiteVideoUrl(sources)) continue
        out.set(id, {
            videoId: String(doc._id),
            thumbnailUrl: videoCdnUrl(doc?.thumbnailKey),
            sources,
        })
    }
    return out
}

/** Hydrate a single block/slot videoId into playable render data, or null. */
export async function resolveSiteVideoForRender(
    siteId: string,
    videoId: string | null | undefined,
): Promise<SiteVideoForRender | null> {
    if (!siteId || !videoId || typeof videoId !== 'string') return null
    return (await resolveSiteVideosForRender(siteId, [videoId])).get(videoId) ?? null
}

/** Escape JSON for embedding in an HTML attribute. */
function siteVideoSourcesAttr(sources: SiteVideoSources): string {
    return JSON.stringify(sources)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
}

function escapeAttr(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
}

/** Muted autoplay loop video for marketing blocks. */
export function renderMutedSiteVideo(options: {
    video: SiteVideoForRender
    className?: string
}): string {
    const { video, className = 'w-full h-full object-cover' } = options
    const poster = video.thumbnailUrl ? ` poster="${escapeAttr(video.thumbnailUrl)}"` : ''
    return `<video class="${escapeAttr(className)}" autoplay loop muted playsinline preload="metadata"${poster} data-site-video data-video-muted="true" data-video-sources="${siteVideoSourcesAttr(video.sources)}"></video>`
}

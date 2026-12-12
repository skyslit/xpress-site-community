import { z } from 'zod'

export const productMediaItemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('image'),
    imageId: z.string().min(1),
    fitMode: z.enum(['cover', 'fit']).optional(),
  }),
  z.object({
    kind: z.literal('video'),
    videoId: z.string().min(1),
    fitMode: z.enum(['cover', 'fit']).optional(),
  }),
  z.object({
    kind: z.literal('youtube'),
    youtubeId: z.string().regex(/^[a-zA-Z0-9_-]{11}$/),
  }),
])

export type ProductMediaItem = z.infer<typeof productMediaItemSchema>

type LegacyProductImages = {
  images: string[]
  imageOptions: Array<{ imageId: string; fitMode?: 'cover' | 'fit' }>
}

function mediaFromLegacyImages(
  images: string[] | undefined,
  imageOptions: Array<{ imageId?: string; fitMode?: string }> | undefined,
): ProductMediaItem[] {
  if (!Array.isArray(images) || images.length === 0) return []
  return images
    .filter((imageId): imageId is string => typeof imageId === 'string' && imageId.length > 0)
    .map((imageId) => {
      const matched = (imageOptions || []).find((opt) => opt?.imageId === imageId)
      return {
        kind: 'image' as const,
        imageId,
        fitMode: matched?.fitMode === 'fit' ? ('fit' as const) : ('cover' as const),
      }
    })
}

function legacyImagesFromMedia(media: ProductMediaItem[]): LegacyProductImages {
  const images: string[] = []
  const imageOptions: Array<{ imageId: string; fitMode: 'cover' | 'fit' }> = []
  for (const item of media) {
    if (item.kind !== 'image') continue
    images.push(item.imageId)
    imageOptions.push({
      imageId: item.imageId,
      fitMode: item.fitMode === 'fit' ? 'fit' : 'cover',
    })
  }
  return { images, imageOptions }
}

/**
 * Dual-write `media` + `images`/`imageOptions` for listing/SEO readers.
 * Prefer explicit `media` when provided.
 * Images-only updates keep existing non-image slots so clients that omit `media`
 * cannot wipe uploaded videos or YouTube items.
 */
export function normalizeProductMediaFields(
  input: {
    media?: ProductMediaItem[]
    images?: string[]
    imageOptions?: Array<{ imageId: string; fitMode?: 'cover' | 'fit' }>
  },
  options?: {
    existingMedia?: ProductMediaItem[]
  },
): {
  media: ProductMediaItem[]
  images: string[]
  imageOptions: Array<{ imageId: string; fitMode?: 'cover' | 'fit' }>
} {
  if (Array.isArray(input.media)) {
    const legacy = legacyImagesFromMedia(input.media)
    return {
      media: input.media,
      images: legacy.images,
      imageOptions: legacy.imageOptions,
    }
  }

  const imageMedia = mediaFromLegacyImages(input.images ?? [], input.imageOptions ?? [])
  const existingNonImages = (options?.existingMedia ?? []).filter(
    (item) => item.kind === 'video' || item.kind === 'youtube',
  )
  const media = [...imageMedia, ...existingNonImages]
  const legacy = legacyImagesFromMedia(media)
  return {
    media,
    images: legacy.images,
    imageOptions: legacy.imageOptions,
  }
}

/** Video ids referenced by media items (deduped, non-empty). */
export function videoIdsFromMedia(media: ProductMediaItem[] | undefined): string[] {
  if (!Array.isArray(media) || media.length === 0) return []
  const ids = new Set<string>()
  for (const item of media) {
    if (item.kind === 'video' && item.videoId) ids.add(item.videoId)
  }
  return [...ids]
}

/** Resolve `media` from product docs that still only have legacy `images`. */
export function resolveProductMediaFromDoc(
  product: Record<string, unknown> | null | undefined,
): ProductMediaItem[] {
  if (!product) return []
  if (Array.isArray(product.media)) {
    return product.media as ProductMediaItem[]
  }
  return mediaFromLegacyImages(
    product.images as string[] | undefined,
    product.imageOptions as Array<{ imageId?: string; fitMode?: string }> | undefined,
  )
}

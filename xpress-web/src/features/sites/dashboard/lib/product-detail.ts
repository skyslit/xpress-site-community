import { toast } from 'sonner'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import type { ApiProductDetail } from '@/features/sites/api/products.schemas'
import type { Site } from '@/features/sites/api/sites.api'
import { resolveProductMedia } from '@/features/sites/lib/new-product-form'
import {
  siteVideoPreviewUrl,
  siteVideoThumbnailUrl,
} from '@/features/sites/lib/site-video-cdn'
import { getStoreUrl } from '@/features/sites/lib/site-url'
import {
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from '@/features/sites/lib/youtube-id'

export type ProductDigitalLink = {
  label: string
  url: string
}

export type ProductLinkedVariant = {
  productId: string
  productTitle: string
  productImageId?: string
  price?: number | null
}

export type ProductDetail = ApiProductDetail & {
  linkedVariants?: ProductLinkedVariant[]
  digitalLinks?: ProductDigitalLink[]
}

export type StarBreakdownItem = {
  stars: 1 | 2 | 3 | 4 | 5
  count: number
}

export function mapLinkedMappingsToVariants(
  mappings:
    | Array<{
        productId?: string | null
        productTitle?: string
        productImageId?: string
        price?: number | null
      }>
    | undefined,
  currentProductId: string,
): ProductLinkedVariant[] {
  if (!mappings?.length) return []

  return mappings
    .filter((m) => m.productId && m.productId !== currentProductId)
    .map((m) => ({
      productId: m.productId!,
      productTitle: m.productTitle ?? 'Variant',
      productImageId: m.productImageId,
      price: m.price ?? null,
    }))
}

export type ProductGalleryItem =
  | { kind: 'image'; url: string }
  | { kind: 'video'; videoId: string; posterUrl: string; videoUrl: string }
  | { kind: 'youtube'; youtubeId: string; posterUrl: string; embedUrl: string }

/** Mixed gallery for admin product detail (images + video preview via CDN). */
export function getProductGalleryItems(
  siteId: string,
  product: Pick<ProductDetail, 'media' | 'images' | 'imageOptions'>,
): ProductGalleryItem[] {
  const media = resolveProductMedia(product)
  const items: ProductGalleryItem[] = []
  for (const item of media) {
    if (item.kind === 'image') {
      const url = getSiteAssetUrl(siteId, item.imageId)
      if (url) items.push({ kind: 'image', url })
      continue
    }
    if (item.kind === 'youtube') {
      items.push({
        kind: 'youtube',
        youtubeId: item.youtubeId,
        posterUrl: youtubeThumbnailUrl(item.youtubeId),
        embedUrl: youtubeEmbedUrl(item.youtubeId),
      })
      continue
    }
    items.push({
      kind: 'video',
      videoId: item.videoId,
      posterUrl: siteVideoThumbnailUrl(siteId, item.videoId),
      videoUrl: siteVideoPreviewUrl(siteId, item.videoId),
    })
  }
  return items
}

export function getProductStorefrontUrl(
  site: Site | null | undefined,
  productSlug: string | null | undefined,
): string | null {
  if (!productSlug) return null
  const storeUrl = getStoreUrl(site)
  if (!storeUrl) return null
  return `${storeUrl.replace(/\/$/, '')}/store/products/details?p=${encodeURIComponent(productSlug)}`
}

export function getStarBreakdown(
  customerRatings: ProductDetail['customerRatings'],
): StarBreakdownItem[] {
  if (!customerRatings) {
    return [
      { stars: 5, count: 0 },
      { stars: 4, count: 0 },
      { stars: 3, count: 0 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ]
  }

  return [
    { stars: 5, count: customerRatings.five },
    { stars: 4, count: customerRatings.four },
    { stars: 3, count: customerRatings.three },
    { stars: 2, count: customerRatings.two },
    { stars: 1, count: customerRatings.one },
  ]
}

export {
  getProductDisplayStock,
  getProductDisplayStock as getTotalVariantStock,
  isProductOutOfStock,
} from '@/features/sites/lib/product-stock'

export async function shareProduct(url: string | null, productName: string) {
  if (!url) {
    toast.error('Store link is not available for this product.')
    return
  }

  const message = `Check out this product: ${productName}\n${url}`

  if (navigator.share) {
    try {
      await navigator.share({ title: productName, text: message, url })
    } catch {
      // User dismissed the share sheet.
    }
    return
  }

  try {
    await navigator.clipboard.writeText(message)
    toast.success('Link copied to clipboard')
  } catch {
    toast.error('Could not copy link')
  }
}

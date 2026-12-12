import { useState } from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PackageIcon,
  PlayIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { adminSiteVideoProps } from '@/features/sites/lib/site-video-cdn'
import type { ProductGalleryItem } from '../../../lib/product-detail'

type ProductImageGalleryProps = {
  items: ProductGalleryItem[]
  productName: string
}

export const ProductImageGallery = ({
  items,
  productName,
}: ProductImageGalleryProps) => {
  const [activeIndex, setActiveIndex] = useState(0)
  const hasItems = items.length > 0
  const current = hasItems ? items[activeIndex] : null
  const hasMultiple = items.length > 1

  const goTo = (index: number) => {
    if (!hasItems) return
    setActiveIndex((index + items.length) % items.length)
  }

  const thumbUrl = (item: ProductGalleryItem) =>
    item.kind === 'image' ? item.url : item.posterUrl

  const itemKey = (item: ProductGalleryItem, index: number) => {
    if (item.kind === 'youtube') return `youtube-${item.youtubeId}-${index}`
    if (item.kind === 'video') return `video-${item.videoId}-${index}`
    return `image-${item.url}-${index}`
  }

  return (
    <div className="min-w-0 space-y-3">
      <div
        className={cn(
          'grid min-w-0 items-stretch gap-4',
          hasMultiple ? 'grid-cols-[3.5rem_minmax(0,1fr)]' : 'grid-cols-1',
        )}
      >
        {hasMultiple ? (
          <div className="flex h-0 min-h-full flex-col gap-2 overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((item, index) => (
              <button
                key={itemKey(item, index)}
                type="button"
                onClick={() => setActiveIndex(index)}
                className={cn(
                  'relative size-14 shrink-0 overflow-hidden rounded-md border-2 transition-colors',
                  index === activeIndex
                    ? 'border-foreground'
                    : 'border-transparent hover:border-border',
                )}
                aria-label={
                  item.kind === 'image'
                    ? `View image ${index + 1}`
                    : `View video ${index + 1}`
                }
              >
                <img
                  src={thumbUrl(item)}
                  alt=""
                  className="size-full object-cover"
                />
                {item.kind !== 'image' ? (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                    <span className="flex size-6 items-center justify-center rounded-full bg-black/55 text-white">
                      <PlayIcon
                        className="size-3 fill-current"
                        aria-hidden="true"
                      />
                    </span>
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}

        <div className="relative aspect-square min-w-0 overflow-hidden rounded-xl border border-border bg-muted/40">
          {current?.kind === 'youtube' ? (
            <iframe
              key={current.youtubeId}
              src={current.embedUrl}
              title={`${productName} YouTube video`}
              className="size-full border-0 bg-black"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : current?.kind === 'video' ? (
            <video
              key={current.videoId}
              src={current.videoUrl}
              poster={current.posterUrl}
              {...adminSiteVideoProps}
              className="relative z-0 size-full object-contain bg-black"
              aria-label={`${productName} video`}
            />
          ) : current?.kind === 'image' ? (
            <img
              src={current.url}
              alt={productName}
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center">
              <PackageIcon
                className="size-16 text-muted-foreground/50"
                aria-hidden="true"
              />
            </div>
          )}

          {hasMultiple ? (
            <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex items-center justify-between px-2">
              <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                className="pointer-events-auto bg-background/90 shadow-sm"
                onClick={() => goTo(activeIndex - 1)}
                aria-label="Previous media"
              >
                <ChevronLeftIcon className="size-4" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                className="pointer-events-auto bg-background/90 shadow-sm"
                onClick={() => goTo(activeIndex + 1)}
                aria-label="Next media"
              >
                <ChevronRightIcon className="size-4" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {hasMultiple ? (
        <div className="flex items-center justify-center gap-1.5">
          {items.map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={cn(
                'size-2 rounded-full transition-colors',
                index === activeIndex
                  ? 'bg-foreground'
                  : 'bg-muted-foreground/30 hover:bg-muted-foreground/50',
              )}
              aria-label={`Go to media ${index + 1}`}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

import { ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'

type CatalogProductThumbnailProps = {
  siteId: string
  imageId?: string | null
  size?: 'sm' | 'md'
  className?: string
}

const sizeClasses = {
  sm: 'size-11 rounded-lg',
  md: 'size-12 rounded-lg',
} as const

export const CatalogProductThumbnail = ({
  siteId,
  imageId,
  size = 'md',
  className,
}: CatalogProductThumbnailProps) => {
  const thumb = getSiteAssetUrl(siteId, imageId)

  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden bg-muted/80',
        sizeClasses[size],
        className,
      )}
    >
      {thumb ? (
        <img src={thumb} alt="" className="size-full object-cover" />
      ) : (
        <ImageIcon className="size-4 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  )
}

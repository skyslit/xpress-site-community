import { useState } from 'react'
import { ChevronRightIcon, CropIcon, ImageIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MediaCropDialog } from '../../media/MediaCropStep'
import { MediaPickerDialog } from '../../media/MediaPickerDialog'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'

type ProductSizeChartFieldProps = {
  siteId: string
  imageId: string | null
  onChange: (imageId: string | null) => void
}

export const ProductSizeChartField = ({
  siteId,
  imageId,
  onChange,
}: ProductSizeChartFieldProps) => {
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [cropImageId, setCropImageId] = useState<string | null>(null)

  const handleComplete = (result: { croppedImageId: string }) => {
    setGalleryOpen(false)
    onChange(result.croppedImageId)
  }

  const imageUrl = imageId ? getSiteAssetUrl(siteId, imageId) : ''

  return (
    <>
      <div className="border-t border-border">
        {imageId && imageUrl ? (
          <div className="space-y-3 px-4 py-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Size Reference Chart</p>
              <p className="text-xs text-muted-foreground">
                Upload a size/material chart to display on website
              </p>
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-muted/20">
              <img src={imageUrl} alt="Size chart" className="max-h-64 w-full object-contain" />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setCropImageId(imageId)}
              >
                <CropIcon className="size-3.5" aria-hidden="true" />
                Crop
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setGalleryOpen(true)}>
                Replace chart
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-destructive"
                onClick={() => onChange(null)}
              >
                <Trash2Icon className="size-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            className="flex w-full cursor-pointer items-center gap-3 px-4 py-4 text-left transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted/80">
              <ImageIcon className="size-4 text-foreground" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="block text-sm font-medium text-foreground">Size Reference Chart</span>
              <span className="block text-xs text-muted-foreground">
                Upload a size/material chart to display on website
              </span>
            </span>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        )}
      </div>

      <MediaPickerDialog
        open={galleryOpen}
        siteId={siteId}
        cropType="size-chart"
        onComplete={handleComplete}
        onCancel={() => setGalleryOpen(false)}
      />
      <MediaCropDialog
        siteId={siteId}
        imageId={cropImageId}
        cropType="size-chart"
        onComplete={(result) => {
          onChange(result.croppedImageId)
        }}
        onClose={() => setCropImageId(null)}
      />
    </>
  )
}

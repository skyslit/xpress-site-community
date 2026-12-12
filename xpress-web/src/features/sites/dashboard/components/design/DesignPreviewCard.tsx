import { useEffect, useState } from 'react'
import { InfoIcon, LayoutGridIcon, PencilIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { StorefrontBrowserPreview } from './StorefrontBrowserPreview'
import { StorefrontPhonePreview } from './StorefrontPhonePreview'

const MD_DOWN_QUERY = '(max-width: 767px)'

type DesignPreviewCardProps = {
  previewUrl: string | null
  templateName: string
  unpublishedChangeCount: number
  onChangeTemplate: () => void
  onEditWebsite: () => void
  onReviewAndPublish: () => void
}

function useMdDown() {
  const [isMdDown, setIsMdDown] = useState(() => window.matchMedia(MD_DOWN_QUERY).matches)

  useEffect(() => {
    const media = window.matchMedia(MD_DOWN_QUERY)
    const onChange = () => setIsMdDown(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return isMdDown
}

/** Design hub preview with Change Template / Edit Website actions. */
export const DesignPreviewCard = ({
  previewUrl,
  templateName,
  unpublishedChangeCount,
  onChangeTemplate,
  onEditWebsite,
  onReviewAndPublish,
}: DesignPreviewCardProps) => {
  const isMdDown = useMdDown()

  return (
    <div className="space-y-4 rounded-2xl border border-dashed border-[#ADADAD] bg-[#F5F5F5] p-5 dark:border-muted-foreground/40 dark:bg-muted/40">
      <p className="text-center text-sm font-medium text-[#8E8E93] dark:text-muted-foreground">
        Template / {templateName}
      </p>

      {isMdDown ? (
        <StorefrontPhonePreview previewUrl={previewUrl} />
      ) : (
        <StorefrontBrowserPreview previewUrl={previewUrl} />
      )}

      {unpublishedChangeCount > 0 ? (
        <div className="relative pt-3">
          <Badge
            variant="outline"
            className="absolute top-0 left-3 z-10 h-auto gap-1.5 rounded-full border-[#2C2C2C] bg-[#FBF6D3] py-1 text-[13px] font-medium text-black"
          >
            <span className="flex size-4 items-center justify-center rounded-full border-[1.5px] border-[#F5A524] bg-[#FBF6D3]">
              <InfoIcon className="size-2.5 text-[#F5A524]" aria-hidden="true" />
            </span>
            In Draft
          </Badge>
          <Alert className="border-[1.5px] border-l-[5px] border-[#2C2C2C] bg-[#FBF6D3] px-3.5 pt-5 pb-3.5 text-black">
            <AlertTitle className="mb-1 text-[15px] leading-5 font-semibold text-black">
              You have {unpublishedChangeCount} unpublished{' '}
              {unpublishedChangeCount === 1 ? 'change' : 'changes'}
            </AlertTitle>
            <AlertDescription className="mb-2.5 text-[13px] leading-4.5 text-[#585858]">
              These changes aren&apos;t live yet. Publish them to update your website.
            </AlertDescription>
            <Button
              type="button"
              variant="link"
              className="h-auto justify-start px-0 font-semibold text-black underline"
              onClick={onReviewAndPublish}
            >
              Review & Publish
            </Button>
          </Alert>
        </div>
      ) : null}

      <div className="flex gap-2 md:gap-3">
        <Button
          type="button"
          variant="outline"
          className="min-w-0 flex-1 max-md:h-8 max-md:gap-1 max-md:px-2 max-md:text-xs"
          onClick={onChangeTemplate}
        >
          <LayoutGridIcon className="size-3.5 md:size-4" aria-hidden="true" />
          Change Template
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-w-0 flex-1 max-md:h-8 max-md:gap-1 max-md:px-2 max-md:text-xs"
          onClick={onEditWebsite}
        >
          <PencilIcon className="size-3.5 md:size-4" aria-hidden="true" />
          Edit Website
        </Button>
      </div>
    </div>
  )
}

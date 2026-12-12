import { useEffect, useState } from 'react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'

export type MediaDeleteRequest = {
  fileIds: string[]
  videoIds: string[]
  includeCrops: boolean
  scopeTitle: string
  scopeDescription: string
}

type MediaDeleteConfirmProps = {
  request: MediaDeleteRequest | null
  loading: boolean
  onCancel: () => void
  onConfirm: () => void
}

const USAGE_TITLE = 'Remove from wherever they are used?'
const USAGE_DESCRIPTION =
  'These will be removed wherever they are used on your site (products, banners, and other content). This cannot be undone.'

export const MediaDeleteConfirm = ({
  request,
  loading,
  onCancel,
  onConfirm,
}: MediaDeleteConfirmProps) => {
  const [step, setStep] = useState<1 | 2>(1)

  useEffect(() => {
    setStep(1)
  }, [request])

  if (!request) return null

  if (step === 1) {
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => {
          if (!open) onCancel()
        }}
        title={request.scopeTitle}
        description={request.scopeDescription}
        confirmLabel="Continue"
        cancelLabel="Cancel"
        variant="destructive"
        onConfirm={() => setStep(2)}
      />
    )
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel()
      }}
      title={USAGE_TITLE}
      description={USAGE_DESCRIPTION}
      confirmLabel="Delete"
      cancelLabel="Cancel"
      variant="destructive"
      loading={loading}
      onConfirm={onConfirm}
    />
  )
}

export function buildBurstDeleteAllRequest(
  mainId: string,
  cropCount: number,
): MediaDeleteRequest {
  const cropLabel =
    cropCount === 1 ? '1 cropped version' : `${cropCount} cropped versions`
  return {
    fileIds: [mainId],
    videoIds: [],
    includeCrops: true,
    scopeTitle: 'Delete this photo and its crops?',
    scopeDescription: `This will permanently delete the original photo and ${cropLabel}.`,
  }
}

export type MediaSelection = {
  kind: 'file' | 'video'
  id: string
}

export function buildSelectionDeleteRequest(
  selected: MediaSelection[],
): MediaDeleteRequest {
  const fileIds = selected
    .filter((item) => item.kind === 'file')
    .map((item) => item.id)
  const videoIds = selected
    .filter((item) => item.kind === 'video')
    .map((item) => item.id)

  const fileCount = fileIds.length
  const videoCount = videoIds.length
  const total = fileCount + videoCount

  if (fileCount > 0 && videoCount === 0) {
    return {
      fileIds,
      videoIds,
      includeCrops: false,
      scopeTitle:
        fileCount === 1
          ? 'Delete this photo?'
          : `Delete ${fileCount} selected photos?`,
      scopeDescription:
        fileCount === 1
          ? 'This will permanently delete this photo from your library.'
          : 'This will permanently delete the selected photos from your library.',
    }
  }

  if (videoCount > 0 && fileCount === 0) {
    return {
      fileIds,
      videoIds,
      includeCrops: false,
      scopeTitle:
        videoCount === 1
          ? 'Delete this video?'
          : `Delete ${videoCount} selected videos?`,
      scopeDescription:
        videoCount === 1
          ? 'This will permanently delete this video from your library.'
          : 'This will permanently delete the selected videos from your library.',
    }
  }

  return {
    fileIds,
    videoIds,
    includeCrops: false,
    scopeTitle: `Delete ${total} selected items?`,
    scopeDescription:
      'This will permanently delete the selected photos and videos from your library.',
  }
}

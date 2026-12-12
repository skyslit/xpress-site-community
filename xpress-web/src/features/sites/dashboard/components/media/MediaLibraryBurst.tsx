import { useMemo, type ReactNode, type RefObject } from 'react'
import {
  ArrowLeftIcon,
  ImageIcon,
  Loader2Icon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { apiErrorMessage } from '@/lib/http/errors'
import { formatFileSize } from '@/features/sites/lib/format-file-size'
import type { SiteVideo } from '@/features/sites/api/site-videos.schemas'
import { useMediaLibraryBurst } from '../../hooks/useMediaLibraryBurst'
import { useRetrySiteVideo } from '../../hooks/useSiteVideos'
import {
  MediaDeleteConfirm,
  buildBurstDeleteAllRequest,
  buildSelectionDeleteRequest,
} from './MediaDeleteConfirm'
import {
  LibraryVideoThumb,
  PhotoThumb,
  StackThumb,
  type LibraryFile,
} from './MediaLibraryThumbs'

type MediaLibraryBurstProps = {
  siteId: string
  files: LibraryFile[]
  videos: SiteVideo[]
  allowVideo?: boolean
  isBusy: boolean
  hasNextPage: boolean
  isFetchingNextPage: boolean
  scrollRestoreRef: RefObject<number | null>
  /** Shown right of "Your library" (usage label / helper). */
  storageUsage?: ReactNode
  onLoadMore: () => void
  onSelectFile: (fileId: string, scrollTop: number) => void
  /** When set, tapping a ready library video attaches it (product media). */
  onSelectVideo?: (videoId: string) => void
}

const headerClass =
  'shrink-0 border-b border-border/60 bg-background px-3 py-2.5 sm:px-4'

const libraryGridClass =
  'grid grid-cols-3 items-start content-start gap-x-2 gap-y-2.5 sm:grid-cols-4 sm:gap-x-2.5 sm:gap-y-3'

type MixedItem =
  | { kind: 'file'; sortAt: number; file: LibraryFile }
  | { kind: 'video'; sortAt: number; video: SiteVideo }

function sortKey(iso: string | null | undefined) {
  if (!iso) return 0
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : 0
}

function SelectionHeader({
  selectedCount,
  disabled,
  onDeselect,
  onDelete,
}: {
  selectedCount: number
  disabled: boolean
  onDeselect: () => void
  onDelete: () => void
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="min-h-9 w-fit gap-1.5 px-2"
        disabled={disabled}
        onClick={onDeselect}
      >
        <XIcon className="size-4" aria-hidden="true" />
        Deselect
      </Button>
      <p className="text-center text-sm font-medium tabular-nums text-foreground">
        {selectedCount} selected
      </p>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        className="min-h-9 w-fit justify-self-end gap-1.5"
        disabled={disabled}
        aria-label={`Delete ${selectedCount} selected`}
        onClick={onDelete}
      >
        <Trash2Icon className="size-4" aria-hidden="true" />
        Delete
      </Button>
    </div>
  )
}

export const MediaLibraryBurst = ({
  siteId,
  files,
  videos,
  allowVideo = false,
  isBusy,
  hasNextPage,
  isFetchingNextPage,
  scrollRestoreRef,
  storageUsage,
  onLoadMore,
  onSelectFile,
  onSelectVideo,
}: MediaLibraryBurstProps) => {
  const retryVideo = useRetrySiteVideo(siteId)
  const retryBusyId = retryVideo.isPending
    ? (retryVideo.variables ?? null)
    : null

  const mixedItems = useMemo(() => {
    const items: MixedItem[] = [
      ...files.map((file) => ({
        kind: 'file' as const,
        sortAt: sortKey(file.uploadedAt),
        file,
      })),
      ...videos.map((video) => ({
        kind: 'video' as const,
        sortAt: sortKey(video.createdAt),
        video,
      })),
    ]
    items.sort((a, b) => b.sortAt - a.sortAt)
    return items
  }, [files, videos])

  const {
    scrollParentRef,
    expandedFile,
    cropsQuery,
    selected,
    selectedCount,
    pendingDelete,
    setPendingDelete,
    controlsDisabled,
    isDeleting,
    clearSelection,
    getScrollTop,
    expandFile,
    collapseBurst,
    toggleSelected,
    isSelected,
    runDelete,
  } = useMediaLibraryBurst({
    siteId,
    files,
    isBusy: isBusy || retryVideo.isPending,
    scrollRestoreRef,
  })

  const selecting = selectedCount > 0

  const selectFileForCrop = (fileId: string) => {
    onSelectFile(fileId, getScrollTop())
  }

  const deleteConfirm = (
    <MediaDeleteConfirm
      request={pendingDelete}
      loading={isDeleting}
      onCancel={() => setPendingDelete(null)}
      onConfirm={() => void runDelete()}
    />
  )

  if (expandedFile) {
    const cropFiles = cropsQuery.data?.files ?? []
    const burstItems = [
      {
        id: expandedFile.id,
        fileName: expandedFile.fileName,
        bytes: expandedFile.bytes,
      },
      ...cropFiles.map((file) => ({
        id: file.id,
        fileName: file.fileName,
        bytes: file.bytes,
      })),
    ]
    const groupCount =
      1 + (cropsQuery.data?.files.length ?? expandedFile.cropCount)
    const burstTotalSize = formatFileSize(expandedFile.totalBytes)

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className={headerClass}>
          {selecting ? (
            <SelectionHeader
              selectedCount={selectedCount}
              disabled={controlsDisabled}
              onDeselect={clearSelection}
              onDelete={() =>
                setPendingDelete(buildSelectionDeleteRequest(selected))
              }
            />
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-9 shrink-0 gap-1.5 px-2"
                disabled={controlsDisabled}
                onClick={collapseBurst}
              >
                <ArrowLeftIcon className="size-4" aria-hidden="true" />
                Library
              </Button>
              <div className="min-w-0 flex-1 px-1">
                <p className="truncate text-sm text-muted-foreground">
                  {groupCount} {groupCount === 1 ? 'image' : 'images'}
                  {burstTotalSize ? ` · ${burstTotalSize} total` : null}
                </p>
              </div>
              {cropFiles.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-9 shrink-0 gap-1.5 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={controlsDisabled}
                  onClick={() =>
                    setPendingDelete(
                      buildBurstDeleteAllRequest(
                        expandedFile.id,
                        cropFiles.length,
                      ),
                    )
                  }
                >
                  <Trash2Icon className="size-4" aria-hidden="true" />
                  Delete all
                </Button>
              ) : null}
            </div>
          )}
        </div>

        <div
          ref={scrollParentRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4 sm:py-4"
        >
          {cropsQuery.isPending ? (
            <div className="flex min-h-48 items-center justify-center">
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : cropsQuery.isError ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground sm:text-sm">
              <ImageIcon className="size-8 opacity-50" />
              Failed to load cropped images
            </div>
          ) : (
            <div className={libraryGridClass}>
              {burstItems.map((file) => {
                const selectedItem = isSelected({ kind: 'file', id: file.id })
                const isOriginal = file.id === expandedFile.id
                const selectable = !isOriginal || cropFiles.length === 0
                return (
                  <PhotoThumb
                    key={file.id}
                    siteId={siteId}
                    fileId={file.id}
                    fileName={file.fileName}
                    bytes={file.bytes}
                    disabled={controlsDisabled}
                    selected={selectedItem}
                    dimmed={selecting && !selectedItem}
                    selecting={selecting}
                    selectable={selectable}
                    onActivate={() => selectFileForCrop(file.id)}
                    onToggleSelect={() =>
                      toggleSelected({ kind: 'file', id: file.id })
                    }
                  />
                )
              })}
            </div>
          )}
        </div>

        {deleteConfirm}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={headerClass}>
        {selecting ? (
          <SelectionHeader
            selectedCount={selectedCount}
            disabled={controlsDisabled}
            onDeselect={clearSelection}
            onDelete={() =>
              setPendingDelete(buildSelectionDeleteRequest(selected))
            }
          />
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Your library</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
                {allowVideo
                  ? 'Photos and videos · Tap a stack to browse crops'
                  : 'Photos · Tap a stack to browse crops'}
              </p>
            </div>
            {storageUsage ?? null}
          </div>
        )}
      </div>

      <div
        ref={scrollParentRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4 sm:py-4"
      >
        <div className={libraryGridClass}>
          {mixedItems.map((item) => {
            if (item.kind === 'video') {
              const video = item.video
              const selectedItem = isSelected({
                kind: 'video',
                id: video.id,
              })
              return (
                <LibraryVideoThumb
                  key={`video-${video.id}`}
                  video={video}
                  disabled={controlsDisabled}
                  selected={selectedItem}
                  dimmed={selecting && !selectedItem}
                  selecting={selecting}
                  busy={retryBusyId === video.id}
                  onToggleSelect={() =>
                    toggleSelected({ kind: 'video', id: video.id })
                  }
                  onSelect={
                    onSelectVideo && video.status === 'ready'
                      ? () => onSelectVideo(video.id)
                      : undefined
                  }
                  onRetry={() => {
                    void retryVideo
                      .mutateAsync(video.id)
                      .then(() => toast.message('Processing restarted'))
                      .catch((error) =>
                        toast.error(
                          apiErrorMessage(error, 'Could not retry video'),
                        ),
                      )
                  }}
                />
              )
            }

            const file = item.file
            const selectedItem = isSelected({ kind: 'file', id: file.id })
            const dimmed = selecting && !selectedItem

            if (file.cropCount > 0) {
              return (
                <StackThumb
                  key={`file-${file.id}`}
                  siteId={siteId}
                  file={file}
                  disabled={controlsDisabled || selecting}
                  dimmed={dimmed}
                  onOpen={() => expandFile(file.id)}
                />
              )
            }

            return (
              <PhotoThumb
                key={`file-${file.id}`}
                siteId={siteId}
                fileId={file.id}
                fileName={file.fileName}
                bytes={file.bytes}
                disabled={controlsDisabled}
                selected={selectedItem}
                dimmed={dimmed}
                selecting={selecting}
                onActivate={() => selectFileForCrop(file.id)}
                onToggleSelect={() =>
                  toggleSelected({ kind: 'file', id: file.id })
                }
              />
            )
          })}
        </div>

        {hasNextPage ? (
          <div className="flex justify-center pt-4 pb-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10"
              disabled={isFetchingNextPage || controlsDisabled}
              onClick={onLoadMore}
            >
              {isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          </div>
        ) : null}
      </div>

      {deleteConfirm}
    </div>
  )
}

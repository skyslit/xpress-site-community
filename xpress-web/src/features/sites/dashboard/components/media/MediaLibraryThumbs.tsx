import { useState } from 'react'
import {
  CheckIcon,
  CropIcon,
  Loader2Icon,
  PlayIcon,
  PlusIcon,
  VideoIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { formatFileSize } from '@/features/sites/lib/format-file-size'
import type { SiteVideo } from '@/features/sites/api/site-videos.schemas'
import { videoPreviewSrc, videoStatusLabel } from './video-status'

export type LibraryFile = {
  id: string
  fileName: string
  cropCount: number
  bytes: number
  totalBytes: number
  uploadedAt?: string
}

/** Shared horizontal inset for the front stack card and its FileMeta row. */
const STACK_FRONT_INSET = '6%'

function SelectionCheck({
  selected,
  disabled,
  onToggle,
}: {
  selected: boolean
  disabled: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={selected ? 'Deselect' : 'Select'}
      aria-pressed={selected}
      className={cn(
        'absolute top-2 left-2 z-20 flex size-5 cursor-default items-center justify-center rounded-full border-[1.5px] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-white/95 bg-black/20 text-transparent backdrop-blur-[2px]',
      )}
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
    >
      <CheckIcon className="size-3" strokeWidth={3} aria-hidden="true" />
    </button>
  )
}

/** Filename left, size right — fixed two-column row so labels align across thumbs. */
function FileMeta({ name, sizeLabel }: { name: string; sizeLabel: string | null }) {
  return (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-1.5">
      <p className="min-w-0 truncate text-[10px] font-medium leading-tight text-foreground sm:text-[11px]">
        {name}
      </p>
      <p className="shrink-0 text-right text-[10px] leading-tight tabular-nums text-muted-foreground">
        {sizeLabel ?? '\u00a0'}
      </p>
    </div>
  )
}

const thumbFrameClass = 'relative aspect-square w-full rounded-xl bg-muted/20'

export function StackThumb({
  siteId,
  file,
  disabled,
  dimmed,
  onOpen,
}: {
  siteId: string
  file: LibraryFile
  disabled: boolean
  dimmed: boolean
  onOpen: () => void
}) {
  const src = getSiteAssetUrl(siteId, file.id)
  const cropLabel = file.cropCount === 1 ? '1 crop' : `${file.cropCount} crops`
  const sizeLabel = formatFileSize(file.totalBytes)
  const name = file.fileName || 'Photo'

  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-1.5', dimmed && 'opacity-45')}>
      <div className={thumbFrameClass}>
        <button
          type="button"
          disabled={disabled}
          onClick={onOpen}
          aria-label={[
            name,
            cropLabel,
            sizeLabel ? `${sizeLabel} total` : null,
            'Tap to view all',
          ]
            .filter(Boolean)
            .join(', ')}
          className="absolute inset-0 cursor-pointer rounded-xl transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:opacity-80 disabled:pointer-events-none disabled:opacity-50"
        >
          <span
            aria-hidden="true"
            className="absolute top-[6%] bottom-[12%] translate-x-2 -rotate-6 rounded-lg border border-border/70 bg-muted shadow-sm"
            style={{ left: '14%', right: '14%' }}
          />
          <span
            aria-hidden="true"
            className="absolute top-[8%] bottom-[8%] translate-x-1 -rotate-3 overflow-hidden rounded-lg border border-border/80 bg-muted shadow-sm"
            style={{ left: '10%', right: '10%' }}
          >
            <img
              src={src}
              alt=""
              className="size-full object-cover opacity-50"
              loading="lazy"
            />
          </span>
          <span
            className="absolute top-[10%] bottom-[2%] overflow-hidden rounded-lg border border-border bg-muted shadow-md"
            style={{ left: STACK_FRONT_INSET, right: STACK_FRONT_INSET }}
          >
            <img
              src={src}
              alt={name}
              className="size-full object-cover"
              loading="lazy"
            />
          </span>
        </button>

        <span className="pointer-events-none absolute top-2 right-2 z-10 flex max-w-[calc(100%-2.5rem)] items-center gap-1 rounded-md bg-foreground/90 px-1.5 py-1 text-[10px] font-medium text-background shadow-sm sm:text-[11px]">
          <CropIcon className="size-3 shrink-0 opacity-90" aria-hidden="true" />
          <span className="truncate">{cropLabel}</span>
        </span>
      </div>

      <div
        className="min-w-0"
        style={{ paddingLeft: STACK_FRONT_INSET, paddingRight: STACK_FRONT_INSET }}
      >
        <FileMeta name={name} sizeLabel={sizeLabel} />
      </div>
    </div>
  )
}

export function PhotoThumb({
  siteId,
  fileId,
  fileName,
  bytes,
  disabled,
  selected,
  dimmed,
  selecting,
  selectable = true,
  onActivate,
  onToggleSelect,
}: {
  siteId: string
  fileId: string
  fileName: string
  bytes: number
  disabled: boolean
  selected: boolean
  dimmed: boolean
  selecting: boolean
  selectable?: boolean
  onActivate: () => void
  onToggleSelect: () => void
}) {
  const sizeLabel = formatFileSize(bytes)
  const name = fileName || 'Photo'

  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-1.5', dimmed && 'opacity-45')}>
      <div className={cn(thumbFrameClass, selected && 'scale-[0.97]')}>
        <button
          type="button"
          disabled={disabled}
          className="absolute inset-0 cursor-pointer overflow-hidden rounded-xl border border-border/70 bg-muted/30 transition-[opacity,box-shadow] duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:opacity-80 disabled:pointer-events-none disabled:opacity-50"
          onClick={() => {
            if (selecting && selectable) {
              onToggleSelect()
              return
            }
            onActivate()
          }}
          aria-label={[name, sizeLabel].filter(Boolean).join(', ')}
        >
          <img
            src={getSiteAssetUrl(siteId, fileId)}
            alt={name}
            className="size-full object-cover"
            loading="lazy"
          />
          {selected ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-primary/15"
            />
          ) : null}
        </button>

        {selectable ? (
          <SelectionCheck
            selected={selected}
            disabled={disabled}
            onToggle={onToggleSelect}
          />
        ) : null}
      </div>

      <div className="min-w-0 px-0.5">
        <FileMeta name={name} sizeLabel={sizeLabel} />
      </div>
    </div>
  )
}

/** Square library tile for a site video — same select/delete pattern as photos. */
export function LibraryVideoThumb({
  video,
  disabled,
  selected,
  dimmed,
  selecting,
  busy,
  onToggleSelect,
  onSelect,
  onRetry,
}: {
  video: SiteVideo
  disabled: boolean
  selected: boolean
  dimmed: boolean
  selecting: boolean
  busy: boolean
  onToggleSelect: () => void
  /** Product attach: tap ready video to select instead of preview. */
  onSelect?: () => void
  onRetry?: () => void
}) {
  const [previewOpen, setPreviewOpen] = useState(false)
  const sizeLabel = formatFileSize(video.totalBytes)
  const name = video.fileName || 'Video'
  const poster = video.thumbnailUrl || undefined
  const src = videoPreviewSrc(video)
  // Original stays playable while optimising; 480p takes over when ready.
  const canPlay = Boolean(src)
  const isProcessing =
    video.status === 'processing' || video.status === 'uploading'
  const isFailed = video.status === 'failed'
  const canRetry = isFailed || video.status === 'uploading'
  const selectable = video.status !== 'processing'
  const statusLabel = videoStatusLabel(video.status)

  return (
    <>
      <div className={cn('flex w-full min-w-0 flex-col gap-1.5', dimmed && 'opacity-45')}>
        <div className={cn(thumbFrameClass, selected && 'scale-[0.97]')}>
          <button
            type="button"
            disabled={
              disabled ||
              (!selecting && !onSelect && !canPlay) ||
              (!selecting && Boolean(onSelect) && video.status !== 'ready')
            }
            className="absolute inset-0 cursor-pointer overflow-hidden rounded-xl border border-border/70 bg-muted/30 text-left transition-[opacity,box-shadow] duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:opacity-80 disabled:pointer-events-none disabled:opacity-50"
            onClick={() => {
              if (selecting) {
                if (selectable) onToggleSelect()
                return
              }
              if (onSelect) {
                onSelect()
                return
              }
              setPreviewOpen(true)
            }}
            aria-label={[
              name,
              sizeLabel,
              video.status !== 'ready' ? statusLabel : null,
              onSelect
                ? video.status === 'ready'
                  ? 'Select video'
                  : null
                : canPlay
                  ? 'Play'
                  : null,
            ]
              .filter(Boolean)
              .join(', ')}
          >
            {poster ? (
              <img
                src={poster}
                alt={name}
                className="size-full object-cover"
                loading="lazy"
              />
            ) : src ? (
              <video
                src={src}
                playsInline
                muted
                preload="metadata"
                className="size-full object-cover"
              />
            ) : (
              <div className="flex size-full items-center justify-center">
                <VideoIcon className="size-8 text-muted-foreground" />
              </div>
            )}
            {selected ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-primary/15"
              />
            ) : null}
            {/* Always mark video tiles so posters read as video in a mixed library. */}
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 z-[1] flex size-6 items-center justify-center rounded-full bg-black/55 text-white shadow-sm">
              <PlayIcon className="size-3 fill-current" aria-hidden="true" />
            </span>
            {!selecting && onSelect && video.status === 'ready' ? (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex size-9 items-center justify-center rounded-full bg-black/55 text-white shadow-sm">
                  <PlusIcon className="size-4" aria-hidden="true" />
                </span>
              </span>
            ) : !selecting && !onSelect && canPlay ? (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex size-9 items-center justify-center rounded-full bg-black/55 text-white shadow-sm">
                  <PlayIcon className="size-4 fill-current" aria-hidden="true" />
                </span>
              </span>
            ) : null}

            {/* Status lives on the media; keep play free while processing. */}
            {isProcessing ? (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center gap-1.5 bg-gradient-to-t from-black/75 via-black/45 to-transparent px-2 pb-2 pt-6 text-[10px] font-medium text-white sm:text-[11px]">
                <Loader2Icon
                  className="size-3 shrink-0 animate-spin"
                  aria-hidden="true"
                />
                <span className="truncate">{statusLabel}</span>
              </span>
            ) : null}

            {isFailed ? (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end bg-gradient-to-t from-black/80 via-black/50 to-transparent px-2 pb-2 pt-6">
                <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-white sm:text-[11px]">
                  {statusLabel}
                </span>
              </span>
            ) : null}
          </button>

          {selectable ? (
            <SelectionCheck
              selected={selected}
              disabled={disabled}
              onToggle={onToggleSelect}
            />
          ) : null}

          {canRetry && onRetry && !selecting ? (
            <button
              type="button"
              disabled={disabled || busy}
              className="absolute right-2 bottom-2 z-20 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-sm disabled:opacity-50 sm:text-[11px]"
              onClick={(event) => {
                event.stopPropagation()
                onRetry()
              }}
            >
              {busy ? '…' : 'Retry'}
            </button>
          ) : null}
        </div>

        <div className="min-w-0 space-y-1 px-0.5">
          <FileMeta name={name} sizeLabel={sizeLabel} />
          {video.errorMessage ? (
            <p className="line-clamp-2 text-[10px] text-destructive sm:text-[11px]">
              {video.errorMessage}
            </p>
          ) : null}
        </div>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-2xl gap-3 p-4 sm:p-5">
          <DialogHeader className="space-y-1 text-left">
            <DialogTitle className="truncate text-base">{name}</DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {[
                sizeLabel ? `${sizeLabel} total` : null,
                isProcessing ? 'Playing original · still processing' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </DialogDescription>
          </DialogHeader>
          {src ? (
            <video
              key={src}
              src={src}
              poster={poster}
              controls
              playsInline
              autoPlay
              className="max-h-[min(70dvh,480px)] w-full rounded-lg bg-black object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

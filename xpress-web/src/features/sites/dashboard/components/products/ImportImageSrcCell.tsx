import { useEffect, useState } from 'react'
import { ImageIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'

const FILE_ID_RE = /^[a-f0-9]{24}$/i

type ImportImageSrcCellProps = {
  siteId: string
  value: string
  disabled: boolean
  hasError?: boolean
  ariaLabel: string
  rowIndex: number
  columnKey: string
  onChange: (value: string) => void
  onPick: () => void
}

export const ImportImageSrcCell = ({
  siteId,
  value,
  disabled,
  hasError,
  ariaLabel,
  rowIndex,
  columnKey,
  onChange,
  onPick,
}: ImportImageSrcCellProps) => {
  const trimmed = value.trim()
  const uploaded = FILE_ID_RE.test(trimmed)
  const [thumbFailed, setThumbFailed] = useState(false)

  useEffect(() => {
    setThumbFailed(false)
  }, [trimmed])

  return (
    <div className="flex h-8 min-w-56 items-center gap-0.5 pr-1">
      <button
        type="button"
        disabled={disabled}
        tabIndex={uploaded ? 0 : -1}
        data-import-row={uploaded ? rowIndex : undefined}
        data-import-col={uploaded ? columnKey : undefined}
        aria-label={`Choose photo for ${ariaLabel}`}
        onClick={(event) => {
          event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          onPick()
        }}
        className="ml-1 flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md text-muted-foreground hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/40 disabled:opacity-50"
      >
        {uploaded && !thumbFailed ? (
          <img
            src={getSiteAssetUrl(siteId, trimmed)}
            alt=""
            className="size-full object-cover"
            onError={() => setThumbFailed(true)}
          />
        ) : (
          <ImageIcon className="size-3.5" aria-hidden="true" />
        )}
      </button>
      {uploaded ? (
        <>
          <span className="min-w-0 flex-1 truncate px-2 text-sm text-muted-foreground">
            Uploaded photo
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            tabIndex={-1}
            disabled={disabled}
            aria-label={`Clear uploaded photo for ${ariaLabel}`}
            className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
            onClick={() => onChange('')}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </>
      ) : (
        <input
          value={value}
          disabled={disabled}
          placeholder="https://"
          data-import-row={rowIndex}
          data-import-col={columnKey}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={hasError || undefined}
          aria-label={ariaLabel}
          className="h-8 min-w-0 flex-1 border-0 bg-transparent px-2 text-sm outline-none focus-visible:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring/40 disabled:opacity-50"
        />
      )}
    </div>
  )
}

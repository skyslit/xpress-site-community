import {
  CopyIcon,
  EyeOffIcon,
  FileUpIcon,
  Link2OffIcon,
  PencilIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'

type ProductsBulkActionsBarProps = {
  selectedCount: number
  pageSelectedCount?: number
  processing: boolean
  progressLabel?: string | null
  placement?: 'header' | 'inline'
  showDuplicate?: boolean
  showPublish?: boolean
  showUnpublish?: boolean
  showUnlink?: boolean
  showExport?: boolean
  onBulkEdit?: () => void
  onExport?: () => void
  onDuplicate?: () => void
  onPublish?: () => void
  onUnpublish?: () => void
  onDelete?: () => void
  onUnlink?: () => void
  onClear: () => void
}

export const ProductsBulkActionsBar = ({
  selectedCount,
  pageSelectedCount,
  processing,
  progressLabel,
  placement = 'inline',
  showDuplicate = false,
  showPublish = false,
  showUnpublish = false,
  showUnlink = false,
  showExport = false,
  onBulkEdit,
  onExport,
  onDuplicate,
  onPublish,
  onUnpublish,
  onDelete,
  onUnlink,
  onClear,
}: ProductsBulkActionsBarProps) => {
  if (selectedCount <= 0) return null

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className={
        placement === 'header'
          ? 'flex max-w-full flex-wrap items-center justify-end gap-2'
          : 'sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/95 px-3 py-2 shadow-sm backdrop-blur supports-backdrop-filter:bg-background/80'
      }
    >
      <span className="font-inter text-sm font-medium text-foreground">
        {selectedCount} selected
        {pageSelectedCount != null && pageSelectedCount < selectedCount
          ? pageSelectedCount === 0
            ? ' · none on this page'
            : ` · ${pageSelectedCount} on this page`
          : ''}
      </span>
      {progressLabel ? (
        <span className="font-inter text-sm text-muted-foreground" aria-live="polite">
          {progressLabel}
        </span>
      ) : null}
      <span className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
      {showExport ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExport}
          disabled={processing}
        >
          <FileUpIcon aria-hidden="true" />
          Export
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onBulkEdit}
        disabled={processing}
      >
        <PencilIcon aria-hidden="true" />
        Bulk edit
      </Button>
      {showDuplicate ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onDuplicate}
          disabled={processing}
        >
          <CopyIcon aria-hidden="true" />
          Duplicate
        </Button>
      ) : null}
      {showPublish ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onPublish}
          disabled={processing}
        >
          <UploadIcon aria-hidden="true" />
          Publish
        </Button>
      ) : null}
      {showUnpublish ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onUnpublish}
          disabled={processing}
        >
          <EyeOffIcon aria-hidden="true" />
          Unpublish
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onDelete}
        disabled={processing}
        className="text-destructive hover:text-destructive"
      >
        <Trash2Icon aria-hidden="true" />
        Delete
      </Button>
      {showUnlink ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onUnlink}
          disabled={processing}
        >
          <Link2OffIcon aria-hidden="true" />
          Unlink
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size={placement === 'header' ? 'icon-sm' : 'sm'}
        onClick={onClear}
        disabled={processing}
        className={placement === 'header' ? undefined : 'sm:ml-auto'}
        aria-label="Clear selection"
      >
        <XIcon aria-hidden="true" />
        {placement === 'header' ? null : 'Clear selection'}
      </Button>
    </div>
  )
}

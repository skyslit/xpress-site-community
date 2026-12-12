import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  /** When true, only the confirm button is shown (informative modal). */
  hideCancel?: boolean
  variant?: 'default' | 'destructive'
  loading?: boolean
  onConfirm: () => void
  onCancel?: () => void
}

export const ConfirmDialog = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  hideCancel = false,
  variant = 'default',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={(nextOpen) => {
      if (loading && !nextOpen) return
      onOpenChange(nextOpen)
    }}
  >
    <DialogContent showCloseButton={!loading}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <DialogFooter>
        {!hideCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (onCancel) onCancel()
              else onOpenChange(false)
            }}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
        )}
        <Button
          type="button"
          variant={variant === 'destructive' ? 'destructive' : 'default'}
          onClick={onConfirm}
          loading={loading}
        >
          {confirmLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)

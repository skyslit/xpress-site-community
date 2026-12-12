import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CHECKOUT_NOTE_MAX_LENGTH } from '@/features/sites/api/checkout-settings.schemas'
import { cn } from '@/lib/utils'

type EditCheckoutMessageDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialMessage?: string
  loading?: boolean
  onSave: (message: string) => boolean | Promise<boolean>
}

export const EditCheckoutMessageDialog = ({
  open,
  onOpenChange,
  initialMessage = '',
  loading = false,
  onSave,
}: EditCheckoutMessageDialogProps) => {
  const [message, setMessage] = useState(initialMessage)

  useEffect(() => {
    if (open) {
      setMessage(initialMessage)
    }
  }, [open, initialMessage])

  const handleSave = async () => {
    const saved = await onSave(message.trim())
    if (saved) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!loading) onOpenChange(next)
      }}
    >
      <DialogContent className="overflow-hidden">
        <DialogHeader>
          <DialogTitle>Custom Message</DialogTitle>
          <DialogDescription>
            This message is shown to customers on the checkout page.
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="checkout-message">Message</Label>
            <span
              className={cn(
                'text-xs tabular-nums text-muted-foreground',
                message.length >= CHECKOUT_NOTE_MAX_LENGTH && 'text-destructive',
              )}
            >
              {message.length}/{CHECKOUT_NOTE_MAX_LENGTH}
            </span>
          </div>
          <Textarea
            id="checkout-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="e.g. Orders placed after 6 PM ship the next business day."
            rows={5}
            maxLength={CHECKOUT_NOTE_MAX_LENGTH}
            className="field-sizing-fixed max-h-48 min-h-28 min-w-0 w-full max-w-full resize-y overflow-x-hidden overflow-y-auto break-all"
            autoFocus
            disabled={loading}
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} loading={loading}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

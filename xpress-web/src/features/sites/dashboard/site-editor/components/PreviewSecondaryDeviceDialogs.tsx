import { useEffect, useState } from 'react'
import { Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { claimPreviewTarget } from '../api/preview-targets.api'
import {
  filterPreviewTargetKeyInput,
  PREVIEW_TARGET_KEY_LENGTH,
} from '../lib/preview-target-key'

export function PreviewEnterCodeDialog({
  open,
  onOpenChange,
  siteId,
  path,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  path: string
}) {
  const [code, setCode] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) {
      setCode('')
      setSubmitting(false)
    }
  }, [open])

  const canSubmit = code.length === PREVIEW_TARGET_KEY_LENGTH && !submitting

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      await claimPreviewTarget({ key: code, siteId, path })
      toast.success('Preview sent to the other device')
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to claim code')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enter code</DialogTitle>
          <DialogDescription>
            Type the 6-character code shown on the other device at /live.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="preview-target-code">Code</Label>
          <Input
            id="preview-target-code"
            value={code}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABCDEF"
            maxLength={PREVIEW_TARGET_KEY_LENGTH}
            onChange={(event) => setCode(filterPreviewTargetKeyInput(event.target.value))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void handleSubmit()
              }
            }}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={!canSubmit} onClick={() => void handleSubmit()}>
            {submitting ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Send preview
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

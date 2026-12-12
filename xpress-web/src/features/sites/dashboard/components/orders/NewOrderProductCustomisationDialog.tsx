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
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'

type NewOrderProductCustomisationDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  productName: string
  label: string
  required: boolean
  onConfirm: (customisation: string) => void
  onSkip?: () => void
}

export const NewOrderProductCustomisationDialog = ({
  open,
  onOpenChange,
  productName,
  label,
  required,
  onConfirm,
  onSkip,
}: NewOrderProductCustomisationDialogProps) => {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setText('')
      setError(null)
    }
  }, [open, productName])

  const handleConfirm = () => {
    const trimmed = text.trim()
    if (!trimmed) {
      setError(`${label} is required`)
      return
    }
    onConfirm(trimmed)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{productName}</DialogTitle>
          <DialogDescription>
            {required ? `${label} is required for this product.` : `Add optional ${label.toLowerCase()}.`}
          </DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel htmlFor="customisation-text">{label}</FieldLabel>
          <Textarea
            id="customisation-text"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (error) setError(null)
            }}
            placeholder={`Enter ${label.toLowerCase()}`}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </Field>

        <DialogFooter className="gap-2 sm:justify-between">
          {!required && onSkip ? (
            <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={onSkip}>
              Skip
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" className="flex-1 sm:flex-none" onClick={handleConfirm}>
            Add to selection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

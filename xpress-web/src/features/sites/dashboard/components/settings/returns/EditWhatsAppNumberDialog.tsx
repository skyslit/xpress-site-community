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
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  DEFAULT_WHATSAPP_DIAL_CODE,
  formatWhatsAppForStorage,
  parseWhatsAppNumber,
  validateWhatsAppInput,
} from '../../../lib/whatsapp-number'

type EditWhatsAppNumberDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialValue?: string
  loading?: boolean
  onSave: (whatsapp: string) => boolean | Promise<boolean>
}

export const EditWhatsAppNumberDialog = ({
  open,
  onOpenChange,
  initialValue = '',
  loading = false,
  onSave,
}: EditWhatsAppNumberDialogProps) => {
  const [countryCode, setCountryCode] = useState(DEFAULT_WHATSAPP_DIAL_CODE)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const parsed = parseWhatsAppNumber(initialValue)
    setCountryCode(parsed.countryCode)
    setPhoneNumber(parsed.phoneNumber)
    setError(null)
  }, [open, initialValue])

  const handleSave = async () => {
    const validationError = validateWhatsAppInput(countryCode, phoneNumber)
    if (validationError) {
      setError(validationError)
      return
    }

    const saved = await onSave(formatWhatsAppForStorage(countryCode, phoneNumber))
    if (saved) onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!loading) onOpenChange(next)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>WhatsApp Number</DialogTitle>
          <DialogDescription>
            Customers use this number for WhatsApp enquiry on product pages.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Field className="w-24 shrink-0">
              <FieldLabel htmlFor="whatsapp-dial">Code</FieldLabel>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                  +
                </span>
                <Input
                  id="whatsapp-dial"
                  inputMode="numeric"
                  value={countryCode}
                  maxLength={4}
                  disabled={loading}
                  onChange={(e) => {
                    setError(null)
                    setCountryCode(e.target.value.replace(/\D/g, ''))
                  }}
                  className="pl-7"
                />
              </div>
            </Field>

            <Field className="min-w-0 flex-1">
              <FieldLabel htmlFor="whatsapp-phone">Phone number</FieldLabel>
              <Input
                id="whatsapp-phone"
                inputMode="tel"
                value={phoneNumber}
                disabled={loading}
                onChange={(e) => {
                  setError(null)
                  setPhoneNumber(e.target.value.replace(/\D/g, ''))
                }}
                placeholder="9876543210"
              />
            </Field>
          </div>

          <FieldDescription>
            Leave the phone number empty to clear the saved WhatsApp number.
          </FieldDescription>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" loading={loading} onClick={() => void handleSave()}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { useState } from 'react'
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
import { paymentMethodsErrorMessage } from '@/features/sites/api/payment-methods.messages'
import { getUpiIdValidationError } from '@/features/sites/lib/payment-methods'

type ConnectUpiDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConnect: (upiId: string) => Promise<void>
  initialUpiId?: string
  loading?: boolean
}

export const ConnectUpiDialog = ({
  open,
  onOpenChange,
  onConnect,
  initialUpiId = '',
  loading = false,
}: ConnectUpiDialogProps) => {
  const [upiId, setUpiId] = useState(initialUpiId)
  const [error, setError] = useState('')

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setUpiId(initialUpiId)
      setError('')
    }
    onOpenChange(next)
  }

  const handleConnect = async () => {
    const validationError = getUpiIdValidationError(upiId)
    if (validationError) {
      setError(validationError)
      return
    }
    try {
      await onConnect(upiId.trim())
    } catch (err) {
      setError(paymentMethodsErrorMessage(err, 'Failed to connect UPI'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect UPI</DialogTitle>
          <DialogDescription>
            Customers will see this UPI ID / QR at checkout. You verify payments manually before
            confirming the order.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="upi-id">UPI ID</Label>
          <Input
            id="upi-id"
            value={upiId}
            onChange={(e) => {
              setUpiId(e.target.value)
              setError('')
            }}
            placeholder="yourname@paytm"
            autoComplete="off"
            disabled={loading}
          />
          <p className="text-xs text-muted-foreground">Example: store@okaxis or merchant@upi</p>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={() => void handleConnect()} loading={loading}>
            Connect
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

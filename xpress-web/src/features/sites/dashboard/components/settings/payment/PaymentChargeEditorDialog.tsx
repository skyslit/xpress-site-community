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
import { cn } from '@/lib/utils'
import type { ChargeType } from '@/features/sites/api/payment-methods.schemas'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type PaymentChargeEditorDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  description?: string
  editorType: ChargeType
  onEditorTypeChange: (type: ChargeType) => void
  editorValue: string
  onEditorValueChange: (value: string) => void
  onSave: () => void
}

export const PaymentChargeEditorDialog = ({
  open,
  onOpenChange,
  title = 'Update Extra Charge',
  description = 'Add a fixed fee or a percentage of the order total at checkout for this payment method.',
  editorType,
  onEditorTypeChange,
  editorValue,
  onEditorValueChange,
  onSave,
}: PaymentChargeEditorDialogProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const numeric = Number(editorValue)
  const canSave =
    Number.isFinite(numeric) &&
    numeric > 0 &&
    (editorType !== 'percentage' || numeric <= 100)
  const showWarning = editorValue.trim() !== '' && (!Number.isFinite(numeric) || numeric <= 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              type="button"
              variant={editorType === 'fixed' ? 'default' : 'outline'}
              size="sm"
              className={cn(editorType === 'fixed' && 'pointer-events-none')}
              onClick={() => onEditorTypeChange('fixed')}
            >
              Fixed
            </Button>
            <Button
              type="button"
              variant={editorType === 'percentage' ? 'default' : 'outline'}
              size="sm"
              className={cn(editorType === 'percentage' && 'pointer-events-none')}
              onClick={() => onEditorTypeChange('percentage')}
            >
              Percentage
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="charge-value">
              {editorType === 'percentage' ? 'Percentage (%)' : `Amount (${currencySymbol})`}
            </Label>
            <Input
              id="charge-value"
              type="number"
              min={0}
              step={editorType === 'percentage' ? 1 : 0.01}
              value={editorValue}
              onChange={(e) => onEditorValueChange(e.target.value)}
              placeholder={editorType === 'percentage' ? '10' : '50'}
            />
            {showWarning && (
              <p className="text-sm text-destructive">Enter a value greater than 0</p>
            )}
            {editorType === 'percentage' && Number.isFinite(numeric) && numeric > 100 && (
              <p className="text-sm text-destructive">Percentage cannot exceed 100%</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={!canSave}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { useMemo, useState } from 'react'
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
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  formatRangeLabel,
  getEndOptionsForStart,
  type ConditionalRateEntry,
} from '../../../lib/shipping-delivery'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type ConditionalRateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  lowerRangeGrams: number
  isIndia: boolean
  onAdd: (entry: ConditionalRateEntry) => void
}

export const ConditionalRateDialog = ({
  open,
  onOpenChange,
  lowerRangeGrams,
  isIndia,
  onAdd,
}: ConditionalRateDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      {open ? (
        <ConditionalRateDialogBody
          lowerRangeGrams={lowerRangeGrams}
          isIndia={isIndia}
          onAdd={(entry) => {
            onAdd(entry)
            onOpenChange(false)
          }}
          onCancel={() => onOpenChange(false)}
        />
      ) : null}
    </DialogContent>
  </Dialog>
)

const ConditionalRateDialogBody = ({
  lowerRangeGrams,
  isIndia,
  onAdd,
  onCancel,
}: {
  lowerRangeGrams: number
  isIndia: boolean
  onAdd: (entry: ConditionalRateEntry) => void
  onCancel: () => void
}) => {
  const endOptions = useMemo(
    () => getEndOptionsForStart(lowerRangeGrams),
    [lowerRangeGrams],
  )
  const [upperRangeGrams, setUpperRangeGrams] = useState(
    endOptions[0] ?? lowerRangeGrams + 500,
  )
  const [withinDistrict, setWithinDistrict] = useState('')
  const [withinState, setWithinState] = useState('')
  const [outOfState, setOutOfState] = useState('')

  const canAdd = endOptions.length > 0

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add conditional rate</DialogTitle>
        <DialogDescription>
          Charge extra when the package is heavier than the previous weight tier.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel>From</FieldLabel>
          <Input value={formatRangeLabel(lowerRangeGrams)} disabled />
        </Field>
        <Field>
          <FieldLabel htmlFor="rate-to">To</FieldLabel>
          <Select
            value={String(upperRangeGrams)}
            onValueChange={(value) => setUpperRangeGrams(Number(value))}
            disabled={!canAdd}
          >
            <SelectTrigger id="rate-to" className="w-full">
              <SelectValue placeholder="Select weight" />
            </SelectTrigger>
            <SelectContent>
              {endOptions.map((grams) => (
                <SelectItem key={grams} value={String(grams)}>
                  {formatRangeLabel(grams)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {isIndia ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <FeeField
            id="cond-district"
            label="Within district"
            value={withinDistrict}
            onChange={setWithinDistrict}
          />
          <FeeField
            id="cond-state"
            label="Within state"
            value={withinState}
            onChange={setWithinState}
          />
          <FeeField id="cond-out" label="Out of state" value={outOfState} onChange={setOutOfState} />
        </div>
      ) : (
        <FeeField
          id="cond-fee"
          label="Shipping fee"
          value={withinDistrict}
          onChange={setWithinDistrict}
        />
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={!canAdd}
          onClick={() =>
            onAdd({
              withinDistrict,
              withinState,
              outOfState,
              lowerRangeGrams,
              upperRangeGrams,
            })
          }
        >
          Add rate
        </Button>
      </DialogFooter>
    </>
  )
}

const FeeField = ({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}) => {
  const { currencySymbol } = useSiteDashboardContext()

  return (
  <Field>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <div className="flex items-center gap-1.5 rounded-lg border border-input px-3">
      <span className="text-sm text-muted-foreground">{currencySymbol}</span>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
        placeholder="0.00"
        className="border-0 px-0 focus-visible:ring-0"
      />
    </div>
  </Field>
  )
}

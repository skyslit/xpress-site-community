import { Input } from '@/components/ui/input'
import { FieldDescription } from '@/components/ui/field'
import { cn } from '@/lib/utils'
import {
  convertWarrantyDisplayValue,
  warrantyPeriodDescription,
  type WarrantyUnit,
} from '@/features/sites/lib/trade-policies'

type WarrantyPeriodInputProps = {
  value: string
  unit: WarrantyUnit
  onChange: (next: { value: string; unit: WarrantyUnit }) => void
  disabled?: boolean
  id?: string
}

export const WarrantyPeriodInput = ({
  value,
  unit,
  onChange,
  disabled = false,
  id = 'warranty-period',
}: WarrantyPeriodInputProps) => (
  <div className="space-y-2">
    <div className="flex gap-2">
      <Input
        id={id}
        inputMode="numeric"
        value={value}
        maxLength={unit === 'years' ? 2 : 4}
        disabled={disabled}
        onChange={(e) =>
          onChange({ value: e.target.value.replace(/\D/g, ''), unit })
        }
        placeholder={unit === 'years' ? 'E.g. 1' : 'E.g. 365'}
        className="flex-1"
        aria-label="Warranty period"
      />
      <div
        className="grid shrink-0 grid-cols-2 gap-1 rounded-lg bg-muted p-1"
        role="group"
        aria-label="Warranty unit"
      >
        {(['days', 'years'] as const).map((option) => (
          <button
            key={option}
            type="button"
            disabled={disabled}
            onClick={() => {
              if (option === unit) return
              onChange({
                value: convertWarrantyDisplayValue(value, unit, option),
                unit: option,
              })
            }}
            className={cn(
              'cursor-pointer rounded-md px-2 py-2 text-sm font-medium transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              'disabled:pointer-events-none disabled:opacity-50',
              unit === option
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
            aria-pressed={unit === option}
          >
            {option === 'days' ? 'Days' : 'Years'}
          </button>
        ))}
      </div>
    </div>
    <FieldDescription>{warrantyPeriodDescription(unit)}</FieldDescription>
  </div>
)

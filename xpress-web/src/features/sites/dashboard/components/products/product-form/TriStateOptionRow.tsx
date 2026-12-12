import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import type { TriStateValue } from '@/features/sites/lib/new-product-form'

const OPTIONS: { value: TriStateValue; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'true', label: 'True' },
  { value: 'false', label: 'False' },
]

type TriStateOptionRowProps = {
  label: string
  subtext?: string
  value: TriStateValue
  onValueChange: (value: TriStateValue) => void
  optionLabels?: Partial<Record<TriStateValue, string>>
  disabled?: boolean
  onDisabledPress?: () => void
}

export const TriStateOptionRow = ({
  label,
  subtext,
  value,
  onValueChange,
  optionLabels,
  disabled = false,
  onDisabledPress,
}: TriStateOptionRowProps) => (
  <div className={cn('space-y-3 px-4 py-4', disabled && 'opacity-50')}>
    <div className="space-y-0.5">
      <p className="text-sm font-medium text-foreground">{label}</p>
      {subtext ? <p className="text-xs text-muted-foreground">{subtext}</p> : null}
    </div>
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(next) => {
        if (disabled) {
          onDisabledPress?.()
          return
        }
        if (next === 'default' || next === 'true' || next === 'false') {
          onValueChange(next)
        }
      }}
      className="flex w-full"
    >
      {OPTIONS.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="flex-1"
        >
          {optionLabels?.[option.value] ?? option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  </div>
)

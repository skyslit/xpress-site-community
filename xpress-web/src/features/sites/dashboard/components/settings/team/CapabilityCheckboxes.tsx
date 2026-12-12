import { Checkbox } from '@/components/ui/checkbox'
import { FieldLabel } from '@/components/ui/field'
import type { SiteCapabilityRole } from '@/features/sites/api/site-team.schemas'
import { SITE_CAPABILITY_OPTIONS } from '@/features/sites/lib/site-capabilities'

type CapabilityCheckboxesProps = {
  value: SiteCapabilityRole[]
  disabled?: boolean
  onChange: (next: SiteCapabilityRole[]) => void
}

export const CapabilityCheckboxes = ({
  value,
  disabled = false,
  onChange,
}: CapabilityCheckboxesProps) => {
  const toggle = (capability: SiteCapabilityRole, checked: boolean) => {
    if (checked) {
      onChange([...new Set([...value, capability])])
      return
    }
    onChange(value.filter((entry) => entry !== capability))
  }

  return (
    <div className="space-y-2">
      <FieldLabel>Access areas</FieldLabel>
      <div className="grid gap-2 sm:grid-cols-2">
        {SITE_CAPABILITY_OPTIONS.map((option) => {
          const checked = value.includes(option.value)
          const id = `capability-${option.value}`
          return (
            <label
              key={option.value}
              htmlFor={id}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
            >
              <Checkbox
                id={id}
                checked={checked}
                disabled={disabled}
                onCheckedChange={(next) => toggle(option.value, next === true)}
              />
              <span>{option.label}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

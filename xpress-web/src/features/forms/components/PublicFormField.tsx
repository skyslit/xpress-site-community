import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import type { FormField } from '../types'

type PublicFormFieldProps = {
  field: FormField
  value: unknown
  onChange: (value: unknown) => void
  error?: string
  isDarkTheme?: boolean
}

export const PublicFormField = ({
  field,
  value,
  onChange,
  error,
  isDarkTheme = false,
}: PublicFormFieldProps) => {
  const darkInput = isDarkTheme
    ? 'border-gray-600 bg-[#262626] text-white placeholder:text-gray-400'
    : ''

  const labelClass = cn(
    'mb-1.5 block text-sm font-medium',
    isDarkTheme ? 'text-gray-200' : 'text-foreground',
  )

  const renderControl = () => {
    switch (field.type) {
      case 'textarea':
        return (
          <Textarea
            id={field.id}
            value={String(value ?? '')}
            placeholder={field.placeholder}
            required={field.required}
            rows={4}
            className={darkInput}
            onChange={(event) => onChange(event.target.value)}
          />
        )
      case 'select':
        return (
          <select
            id={field.id}
            value={String(value ?? '')}
            required={field.required}
            className={cn(
              'h-9 w-full rounded-md border px-3 text-sm',
              darkInput || 'border-input bg-transparent',
            )}
            onChange={(event) => onChange(event.target.value)}
          >
            <option value="">Select an option</option>
            {(field.options ?? []).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        )
      case 'radio':
        return (
          <div className="space-y-2">
            {(field.options ?? []).map((option) => (
              <label key={option} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={field.id}
                  value={option}
                  checked={value === option}
                  required={field.required}
                  onChange={() => onChange(option)}
                />
                <span className={isDarkTheme ? 'text-gray-200' : ''}>
                  {option}
                </span>
              </label>
            ))}
          </div>
        )
      case 'checkbox': {
        const selected = Array.isArray(value) ? (value as string[]) : []
        return (
          <div className="space-y-2">
            {(field.options ?? []).map((option) => (
              <label key={option} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={selected.includes(option)}
                  onCheckedChange={(checked) => {
                    if (checked === true) {
                      onChange([...selected, option])
                    } else {
                      onChange(selected.filter((item) => item !== option))
                    }
                  }}
                />
                <span className={isDarkTheme ? 'text-gray-200' : ''}>
                  {option}
                </span>
              </label>
            ))}
          </div>
        )
      }
      case 'number':
        return (
          <Input
            id={field.id}
            type="number"
            value={String(value ?? '')}
            placeholder={field.placeholder}
            required={field.required}
            min={field.validation?.min}
            max={field.validation?.max}
            className={darkInput}
            onChange={(event) => onChange(event.target.value)}
          />
        )
      default:
        return (
          <Input
            id={field.id}
            type={field.type}
            value={String(value ?? '')}
            placeholder={field.placeholder}
            required={field.required}
            className={darkInput}
            onChange={(event) => onChange(event.target.value)}
          />
        )
    }
  }

  return (
    <div>
      <Label htmlFor={field.id} className={labelClass}>
        {field.label}
        {field.required ? <span className="text-red-500"> *</span> : null}
      </Label>
      {renderControl()}
      {error ? <p className="mt-1 text-sm text-red-500">{error}</p> : null}
    </div>
  )
}

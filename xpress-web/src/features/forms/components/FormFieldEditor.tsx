import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import type { FormField, FormFieldType } from '../types'

const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: 'text', label: 'Text Input' },
  { value: 'email', label: 'Email' },
  { value: 'number', label: 'Number' },
  { value: 'textarea', label: 'Text Area' },
  { value: 'select', label: 'Select' },
  { value: 'checkbox', label: 'Checkboxes' },
  { value: 'radio', label: 'Radio' },
  { value: 'date', label: 'Date' },
]

type FormFieldEditorProps = {
  field: FormField
  index: number
  canMoveUp: boolean
  canMoveDown: boolean
  onUpdate: (field: FormField) => void
  onDelete: () => void
  onMoveUp: () => void
  onMoveDown: () => void
}

export const FormFieldEditor = ({
  field,
  index,
  canMoveUp,
  canMoveDown,
  onUpdate,
  onDelete,
  onMoveUp,
  onMoveDown,
}: FormFieldEditorProps) => {
  const needsOptions = ['select', 'checkbox', 'radio'].includes(field.type)

  return (
    <div className="rounded-lg border bg-background p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Field {index + 1}
        </span>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!canMoveUp}
            onClick={onMoveUp}
            aria-label="Move field up"
          >
            <ArrowUpIcon className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!canMoveDown}
            onClick={onMoveDown}
            aria-label="Move field down"
          >
            <ArrowDownIcon className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onDelete}
            aria-label="Delete field"
          >
            <Trash2Icon className="size-4 text-destructive" />
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>Field Name</Label>
          <Input
            value={field.label}
            onChange={(event) =>
              onUpdate({ ...field, label: event.target.value })
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label>Type</Label>
          <Select
            value={field.type}
            onValueChange={(value) =>
              onUpdate({ ...field, type: value as FormFieldType })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FIELD_TYPES.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Placeholder</Label>
          <Input
            value={field.placeholder ?? ''}
            onChange={(event) =>
              onUpdate({ ...field, placeholder: event.target.value })
            }
          />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={field.required}
            onCheckedChange={(checked) =>
              onUpdate({ ...field, required: checked === true })
            }
          />
          Required
        </label>

        {needsOptions ? (
          <div className="space-y-2 border-t pt-3">
            <div className="flex items-center justify-between">
              <Label>Options</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onUpdate({
                    ...field,
                    options: [...(field.options ?? []), 'New Option'],
                  })
                }
              >
                Add option
              </Button>
            </div>
            {(field.options ?? []).map((option, optionIndex) => (
              <div key={optionIndex} className="flex gap-2">
                <Input
                  value={option}
                  onChange={(event) => {
                    const next = [...(field.options ?? [])]
                    next[optionIndex] = event.target.value
                    onUpdate({ ...field, options: next })
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    onUpdate({
                      ...field,
                      options: (field.options ?? []).filter(
                        (_, i) => i !== optionIndex,
                      ),
                    })
                  }
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

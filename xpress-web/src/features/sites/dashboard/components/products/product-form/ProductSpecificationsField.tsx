import { PlusIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { createSpecRow, type SpecRow } from '@/features/sites/lib/new-product-form'

type ProductSpecificationsFieldProps = {
  value: SpecRow[]
  onChange: (specifications: SpecRow[]) => void
}

export const ProductSpecificationsField = ({
  value,
  onChange,
}: ProductSpecificationsFieldProps) => {
  const rows = value.length > 0 ? value : [createSpecRow()]

  const updateRow = (id: string, patch: Partial<Pick<SpecRow, 'key' | 'value'>>) => {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  const removeRow = (id: string) => {
    const next = rows.filter((row) => row.id !== id)
    onChange(next.length > 0 ? next : [createSpecRow()])
  }

  const addRow = () => {
    onChange([...rows, createSpecRow()])
  }

  return (
    <div className="space-y-3 border-t border-border px-4 py-4">
      <Field>
        <FieldLabel>Specifications</FieldLabel>
        <FieldDescription className="text-xs">
          Technical details like dimensions, material, or warranty period.
        </FieldDescription>
      </Field>

      <div className="space-y-2">
        {rows.map((row, index) => (
          <div key={row.id} className="flex items-start gap-2">
            <Input
              value={row.key}
              onChange={(e) => updateRow(row.id, { key: e.target.value })}
              placeholder="Name"
              autoComplete="off"
              aria-label={`Specification ${index + 1} name`}
              className="min-w-0 flex-1"
            />
            <Input
              value={row.value}
              onChange={(e) => updateRow(row.id, { value: e.target.value })}
              placeholder="Value"
              autoComplete="off"
              aria-label={`Specification ${index + 1} value`}
              className="min-w-0 flex-1"
            />
            {rows.length > 1 || row.key.trim() || row.value.trim() ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="mt-0.5 shrink-0"
                onClick={() => removeRow(row.id)}
                aria-label={`Remove specification ${index + 1}`}
              >
                <XIcon className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <span className="mt-0.5 size-8 shrink-0" aria-hidden="true" />
            )}
          </div>
        ))}
      </div>

      <Button type="button" variant="outline" size="sm" onClick={addRow} className="gap-1.5">
        <PlusIcon className="size-4" aria-hidden="true" />
        Add specification
      </Button>
    </div>
  )
}

import { PlusIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type ProductFeaturesFieldProps = {
  value: string[]
  onChange: (features: string[]) => void
}

export const ProductFeaturesField = ({ value, onChange }: ProductFeaturesFieldProps) => {
  const features = value.length > 0 ? value : ['']

  const updateAt = (index: number, text: string) => {
    const next = [...features]
    next[index] = text
    onChange(next)
  }

  const removeAt = (index: number) => {
    const next = features.filter((_, i) => i !== index)
    onChange(next.length > 0 ? next : [''])
  }

  const addFeature = () => {
    onChange([...features, ''])
  }

  return (
    <div className="space-y-3 px-4 py-4">
      <Field>
        <FieldLabel>Features</FieldLabel>
        <FieldDescription className="text-xs">
          Short bullet points that highlight what makes this product great.
        </FieldDescription>
      </Field>

      <div className="space-y-2">
        {features.map((feature, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              value={feature}
              onChange={(e) => updateAt(index, e.target.value)}
              placeholder={`Feature ${index + 1}`}
              autoComplete="off"
              aria-label={`Feature ${index + 1}`}
            />
            {features.length > 1 || feature.trim() ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => removeAt(index)}
                aria-label={`Remove feature ${index + 1}`}
              >
                <XIcon className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <span className="size-8 shrink-0" aria-hidden="true" />
            )}
          </div>
        ))}
      </div>

      <Button type="button" variant="outline" size="sm" onClick={addFeature} className="gap-1.5">
        <PlusIcon className="size-4" aria-hidden="true" />
        Add feature
      </Button>
    </div>
  )
}

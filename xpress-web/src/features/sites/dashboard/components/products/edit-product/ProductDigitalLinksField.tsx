import { LinkIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { ProductDigitalLink } from '../../../lib/product-detail'

const MAX_DIGITAL_LINKS = 20

const isValidUrl = (url: string): boolean => {
  const trimmed = url.trim()
  if (!trimmed) return true
  return /^https?:\/\/.+/i.test(trimmed)
}

type ProductDigitalLinksFieldProps = {
  links: ProductDigitalLink[]
  onChange: (links: ProductDigitalLink[]) => void
}

export const ProductDigitalLinksField = ({ links, onChange }: ProductDigitalLinksFieldProps) => {
  const updateLink = (index: number, patch: Partial<ProductDigitalLink>) => {
    onChange(links.map((link, i) => (i === index ? { ...link, ...patch } : link)))
  }

  const removeLink = (index: number) => {
    onChange(links.filter((_, i) => i !== index))
  }

  const addLink = () => {
    if (links.length >= MAX_DIGITAL_LINKS) return
    onChange([...links, { label: '', url: '' }])
  }

  return (
    <div className="divide-y divide-border">
      {links.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
          <LinkIcon className="size-8 text-muted-foreground/50" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">No download links added yet.</p>
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={addLink}>
            <PlusIcon className="size-3.5" aria-hidden="true" />
            Add link
          </Button>
        </div>
      ) : (
        links.map((link, index) => (
          <div key={index} className="space-y-3 px-4 py-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-foreground">Link {index + 1}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => removeLink(index)}
                aria-label={`Remove link ${index + 1}`}
              >
                <Trash2Icon className="size-4 text-muted-foreground" />
              </Button>
            </div>
            <Field>
              <FieldLabel htmlFor={`digital-link-label-${index}`}>Label</FieldLabel>
              <Input
                id={`digital-link-label-${index}`}
                value={link.label}
                onChange={(e) => updateLink(index, { label: e.target.value })}
                placeholder="e.g. PDF manual"
                autoComplete="off"
              />
            </Field>
            <Field data-invalid={!isValidUrl(link.url)}>
              <FieldLabel htmlFor={`digital-link-url-${index}`}>URL</FieldLabel>
              <Input
                id={`digital-link-url-${index}`}
                value={link.url}
                onChange={(e) => updateLink(index, { url: e.target.value })}
                placeholder="https://example.com/file.pdf"
                autoComplete="off"
                aria-invalid={!isValidUrl(link.url)}
              />
              {link.url.trim() && !isValidUrl(link.url) ? (
                <FieldDescription className="text-destructive">
                  URL must start with http:// or https://
                </FieldDescription>
              ) : null}
            </Field>
          </div>
        ))
      )}
      {links.length > 0 && links.length < MAX_DIGITAL_LINKS ? (
        <div className="px-4 py-3">
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={addLink}>
            <PlusIcon className="size-3.5" aria-hidden="true" />
            Add link
          </Button>
        </div>
      ) : null}
    </div>
  )
}

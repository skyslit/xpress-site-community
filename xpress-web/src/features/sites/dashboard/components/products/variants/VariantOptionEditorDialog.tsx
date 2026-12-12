import { useEffect, useState } from 'react'
import { PlusIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type {
  LinkedOption,
  UpdateLinkedOptionPayload,
} from '@/features/sites/api/products.schemas'

type VariantOptionEditorDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  option: LinkedOption | null
  loading?: boolean
  onSave: (payload: UpdateLinkedOptionPayload['newOption']) => void
}

export const VariantOptionEditorDialog = ({
  open,
  onOpenChange,
  option,
  loading = false,
  onSave,
}: VariantOptionEditorDialogProps) => {
  const [label, setLabel] = useState('')
  const [items, setItems] = useState<string[]>([''])
  const [showImageAndPrice, setShowImageAndPrice] = useState(true)

  useEffect(() => {
    if (!open || !option) return
    setLabel(option.label ?? '')
    const names = option.items?.map((item) => item.name).filter(Boolean) ?? []
    setItems(names.length > 0 ? names : [''])
    setShowImageAndPrice(option.showImageAndPrice ?? true)
  }, [open, option])

  const handleSave = () => {
    const trimmedLabel = label.trim()
    if (!trimmedLabel) return
    const normalizedItems = items.map((item) => item.trim()).filter(Boolean)
    if (normalizedItems.length === 0) return
    onSave({
      label: trimmedLabel,
      items: normalizedItems.map((name) => ({ name })),
      showImageAndPrice,
    })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent showCloseButton={!loading}>
        <DialogHeader>
          <DialogTitle className="font-plex text-lg font-semibold text-black dark:text-foreground">
            Edit Variant
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <Field>
            <FieldLabel htmlFor="variant-axis-label" className="font-plex text-sm font-medium">
              Label
            </FieldLabel>
            <Input
              id="variant-axis-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              autoComplete="off"
              className="font-plex"
            />
          </Field>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E5E5E5] px-3 py-2">
            <div className="min-w-0">
              <Label
                htmlFor="variant-show-image-price"
                className="font-plex text-sm font-medium text-foreground"
              >
                Show product image & price
              </Label>
              <p className="font-plex text-xs font-normal text-[#666666]">
                Product image and price will be shown for this variant on site
              </p>
            </div>
            <Switch
              id="variant-show-image-price"
              checked={showImageAndPrice}
              onCheckedChange={setShowImageAndPrice}
            />
          </div>

          <div className="space-y-2">
            <FieldLabel className="font-plex text-sm font-medium">Options</FieldLabel>
            {items.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input
                  value={item}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((value, i) => (i === index ? e.target.value : value)),
                    )
                  }
                  placeholder={`Option ${index + 1}`}
                  autoComplete="off"
                  className="h-14 border-[#E5E5E5] font-plex"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={items.length <= 1}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                  aria-label={`Remove value ${index + 1}`}
                  className="text-black"
                >
                  <XIcon className="size-5" aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => setItems((prev) => [...prev, ''])}
              className="h-auto w-full gap-1 rounded-lg border-dashed border-[#264CDE8B] bg-[#C1E0FF2F] px-3 py-2 font-inter text-xs font-semibold text-[#407BFF] hover:bg-[#C1E0FF2F] hover:text-[#407BFF] hover:opacity-90 md:text-sm"
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              Add Option
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="rounded-[10px] border-[#CCCCCC] font-inter text-xs font-semibold text-black md:text-sm"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            loading={loading}
            disabled={!label.trim() || items.every((item) => !item.trim())}
            className="rounded-[10px] bg-black font-inter text-xs font-semibold text-white hover:bg-black/90 md:text-sm"
          >
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { useState } from 'react'
import { toast } from 'sonner'
import { PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { FormField, SiteForm } from '../types'
import { FormFieldEditor } from './FormFieldEditor'

type FormEditorSheetProps = {
  form: SiteForm
  saving: boolean
  onSave: (form: SiteForm) => void
  onCancel: () => void
}

export const FormEditorSheet = ({
  form,
  saving,
  onSave,
  onCancel,
}: FormEditorSheetProps) => {
  const [title, setTitle] = useState(form.title || '')
  const [description, setDescription] = useState(form.description || '')
  const [fields, setFields] = useState<FormField[]>(form.fields || [])

  const addField = () => {
    setFields((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        type: 'text',
        label: 'New Field',
        required: false,
        options: [],
      },
    ])
  }

  const updateField = (index: number, updated: FormField) => {
    setFields((prev) => prev.map((field, i) => (i === index ? updated : field)))
  }

  const deleteField = (index: number) => {
    setFields((prev) => prev.filter((_, i) => i !== index))
  }

  const moveField = (from: number, to: number) => {
    setFields((prev) => {
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  const handleSave = () => {
    if (!title.trim()) {
      toast.error('Please enter a form title')
      return
    }
    if (fields.length === 0) {
      toast.error('Please add at least one field')
      return
    }
    onSave({
      ...form,
      title: title.trim(),
      description: description.trim(),
      fields,
      updatedAt: new Date(),
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b p-4 text-left sm:p-6">
          <DialogTitle>{form.id ? 'Edit Form' : 'Create New Form'}</DialogTitle>
          <DialogDescription>
            Configure the title, description, and fields for this form.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          <div className="space-y-1.5">
            <Label htmlFor="form-title">
              Form Title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="form-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Enter form title"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="form-description">Description (Optional)</Label>
            <Textarea
              id="form-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Enter form description"
              rows={2}
            />
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Form Fields</h3>
            <Button type="button" size="sm" onClick={addField}>
              <PlusIcon className="size-4" />
              Add Field
            </Button>
          </div>

          {fields.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No fields added yet. Click &quot;Add Field&quot; to get started.
            </p>
          ) : (
            <div className="space-y-3">
              {fields.map((field, index) => (
                <FormFieldEditor
                  key={field.id}
                  field={field}
                  index={index}
                  canMoveUp={index > 0}
                  canMoveDown={index < fields.length - 1}
                  onUpdate={(updated) => updateField(index, updated)}
                  onDelete={() => deleteField(index)}
                  onMoveUp={() => moveField(index, index - 1)}
                  onMoveDown={() => moveField(index, index + 1)}
                />
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="border-t p-4 sm:p-6">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={saving} onClick={handleSave}>
            {saving ? 'Saving...' : 'Save Form'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

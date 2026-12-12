import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useSaveSavedBox } from '../../hooks/useStoreOrderExtras'

type CustomShippingBoxDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  onSaved: (boxKey: string) => void
}

export const CustomShippingBoxDialog = ({
  open,
  onOpenChange,
  siteId,
  onSaved,
}: CustomShippingBoxDialogProps) => {
  const saveBox = useSaveSavedBox(siteId)
  const [name, setName] = useState('')
  const [lengthCm, setLengthCm] = useState('')
  const [breadthCm, setBreadthCm] = useState('')
  const [heightCm, setHeightCm] = useState('')

  const reset = () => {
    setName('')
    setLengthCm('')
    setBreadthCm('')
    setHeightCm('')
  }

  const handleSave = async () => {
    const length = parseFloat(lengthCm)
    const breadth = parseFloat(breadthCm)
    const height = parseFloat(heightCm)
    if (!name.trim() || !Number.isFinite(length) || !Number.isFinite(breadth) || !Number.isFinite(height)) {
      toast.error('Enter a name and valid dimensions')
      return
    }
    if (length <= 0 || breadth <= 0 || height <= 0) {
      toast.error('Dimensions must be greater than zero')
      return
    }

    try {
      const saved = await saveBox.mutateAsync({
        name: name.trim(),
        lengthCm: length,
        breadthCm: breadth,
        heightCm: height,
      })
      toast.success('Custom box saved')
      reset()
      onOpenChange(false)
      onSaved(saved._id)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save box')
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) reset()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Custom shipping box</DialogTitle>
          <DialogDescription>Save a reusable box size for Shiprocket shipments.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <Field>
            <FieldLabel htmlFor="box-name">Box name</FieldLabel>
            <Input id="box-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field>
              <FieldLabel htmlFor="box-length">Length (cm)</FieldLabel>
              <Input id="box-length" value={lengthCm} onChange={(e) => setLengthCm(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="box-breadth">Breadth (cm)</FieldLabel>
              <Input id="box-breadth" value={breadthCm} onChange={(e) => setBreadthCm(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="box-height">Height (cm)</FieldLabel>
              <Input id="box-height" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} />
            </Field>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saveBox.isPending}>
            Save box
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

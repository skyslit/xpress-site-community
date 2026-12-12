import { PromptDialog } from '@/components/common/PromptDialog'

type AddVariantDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  loading?: boolean
  onConfirm: (variantName: string) => void
}

export const AddVariantDialog = ({
  open,
  onOpenChange,
  loading = false,
  onConfirm,
}: AddVariantDialogProps) => (
  <PromptDialog
    open={open}
    onOpenChange={onOpenChange}
    title="Enter Variant Label"
    label="Variant label"
    placeholder="Eg: Colour, Storage, etc."
    defaultValue=""
    confirmLabel="Create Variant"
    loading={loading}
    onConfirm={onConfirm}
  />
)

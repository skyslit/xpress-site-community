import { SaveIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type StickySaveFooterProps = {
  visible: boolean
  disabled?: boolean
  loading?: boolean
  onSave: () => void
  label?: string
  buttonClassName?: string
}

/** Sticky save bar; full-width through md, compact right-aligned from lg. */
export const StickySaveFooter = ({
  visible,
  disabled,
  loading,
  onSave,
  label = 'Save Changes',
  buttonClassName,
}: StickySaveFooterProps) => {
  if (!visible) return null

  return (
    <div className="page-sticky-footer">
      <div className="page-width flex justify-end">
        <Button
          className={cn('w-full gap-2 lg:w-auto', buttonClassName)}
          disabled={disabled}
          loading={loading}
          onClick={onSave}
        >
          <SaveIcon className="size-4" aria-hidden="true" />
          {label}
        </Button>
      </div>
    </div>
  )
}

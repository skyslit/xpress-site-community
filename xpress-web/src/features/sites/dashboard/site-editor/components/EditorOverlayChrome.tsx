import { ChevronLeftIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/** Shared header/footer chrome for the site-editor Dialog settings stack. */
export function EditorOverlayChrome({
  title,
  contextLabel,
  description,
  children,
  onBack,
  onClose,
  onSave,
  saveLabel = 'Save',
  closeLabel = 'Cancel',
}: {
  title: string
  contextLabel?: string
  description?: string
  children: React.ReactNode
  /** When set (stack depth > 1), shows back chevron; Cancel is omitted. */
  onBack?: () => void
  onClose: () => void
  onSave?: () => void
  saveLabel?: string
  closeLabel?: string
}) {
  const showFooter = Boolean(onSave) || !onBack

  return (
    <>
      <DialogHeader className="shrink-0 space-y-1 border-b border-border px-6 py-4 text-left">
        <div className="flex items-center gap-1">
          {onBack ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="-ml-1.5 mt-0.5"
              aria-label="Back"
              onClick={onBack}
            >
              <ChevronLeftIcon className="size-5" />
            </Button>
          ) : null}
          <div className="min-w-0 flex-1 space-y-1">
            <DialogTitle className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span>{title}</span>
              {contextLabel ? (
                <>
                  <span className="font-normal text-muted-foreground">/</span>
                  <span className="truncate font-normal text-muted-foreground">{contextLabel}</span>
                </>
              ) : null}
            </DialogTitle>
            {description ? (
              <p className="text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>
      {showFooter ? (
        <DialogFooter className="shrink-0 gap-2 border-t border-border px-6 py-4 sm:justify-end">
          {onBack ? null : (
            <Button type="button" variant="outline" onClick={onClose}>
              {closeLabel}
            </Button>
          )}
          {onSave ? (
            <Button type="button" onClick={onSave}>
              {saveLabel}
            </Button>
          ) : null}
        </DialogFooter>
      ) : null}
    </>
  )
}

export function dialogWidthForPanelKind(kind: string | undefined): string {
  switch (kind) {
    case 'navbar-footer':
    case 'manage-slides':
    case 'manage-logos':
    case 'manage-testimonials':
    case 'category-selector':
    case 'product-selector':
    case 'button-link-target':
    case 'custom-fields':
    case 'custom-collection':
      return 'sm:max-w-lg'
    default:
      return 'sm:max-w-md'
  }
}

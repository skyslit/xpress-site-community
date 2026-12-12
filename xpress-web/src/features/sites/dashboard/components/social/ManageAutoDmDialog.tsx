import { useEffect, useState } from 'react'
import { LockIcon, PlusIcon, XIcon } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import {
  DEFAULT_TRIGGER_KEYWORDS,
  MAX_CUSTOM_KEYWORDS,
} from '@/features/sites/api/instagram.schemas'

type ManageAutoDmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  customKeywords: string[]
  onSave: (keywords: string[]) => void | Promise<void>
  saving?: boolean
}

export const ManageAutoDmDialog = ({
  open,
  onOpenChange,
  customKeywords,
  onSave,
  saving = false,
}: ManageAutoDmDialogProps) => {
  const [customs, setCustoms] = useState<string[]>([])
  const [draft, setDraft] = useState('')

  useEffect(() => {
    if (!open) return
    setCustoms(customKeywords)
    setDraft('')
    // Reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally omit customKeywords
  }, [open])

  const keywordsFromDraft = (): string[] | null => {
    const value = draft.trim().toLowerCase()
    if (!value) return customs
    if ((DEFAULT_TRIGGER_KEYWORDS as readonly string[]).includes(value)) {
      toast.error('That keyword is already included by default')
      return null
    }
    if (customs.includes(value)) {
      toast.error('Keyword already added')
      return null
    }
    if (customs.length >= MAX_CUSTOM_KEYWORDS) {
      toast.error(`You can add up to ${MAX_CUSTOM_KEYWORDS} custom keywords`)
      return null
    }
    return [...customs, value]
  }

  const addKeyword = () => {
    const next = keywordsFromDraft()
    if (!next) return
    setCustoms(next)
    setDraft('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage Auto DM</DialogTitle>
          <DialogDescription>
            Default keywords always trigger a DM. Add up to {MAX_CUSTOM_KEYWORDS} custom
            words.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Default
            </p>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_TRIGGER_KEYWORDS.map((keyword) => (
                <span
                  key={keyword}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-foreground"
                >
                  <LockIcon className="size-3 text-muted-foreground" />
                  {keyword}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Custom
            </p>
            <div className="mb-3 flex flex-wrap gap-2">
              {customs.length === 0 && (
                <p className="text-sm text-muted-foreground">No custom keywords yet.</p>
              )}
              {customs.map((keyword) => (
                <span
                  key={keyword}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium"
                >
                  {keyword}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setCustoms((prev) => prev.filter((k) => k !== keyword))}
                    className="size-auto rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Remove ${keyword}`}
                  >
                    <XIcon className="size-3" />
                  </Button>
                </span>
              ))}
            </div>
            {customs.length < MAX_CUSTOM_KEYWORDS && (
              <div className="flex gap-2">
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Add keyword…"
                  disabled={saving}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addKeyword()
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={addKeyword}
                  disabled={saving}
                >
                  <PlusIcon className="size-4" />
                </Button>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            loading={saving}
            onClick={() => {
              void (async () => {
                const keywords = keywordsFromDraft()
                if (!keywords) return
                try {
                  await onSave(keywords)
                  onOpenChange(false)
                  toast.success('Auto DM keywords updated')
                } catch {
                  // Caller surfaces the error; keep the dialog open.
                }
              })()
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

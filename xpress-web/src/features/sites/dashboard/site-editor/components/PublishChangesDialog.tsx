import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { queryKeys } from '@/lib/query/keys'
import { apiErrorMessage } from '@/lib/http/errors'
import { publishBuilderPages } from '@/features/sites/api/site-builder.api'
import { useBuilderDrafts } from '../hooks/useBuilderDrafts'

type PublishChangesDialogProps = {
  siteId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  beforePublish?: () => Promise<void>
  onPublished?: () => void
}

export function PublishChangesDialog({
  siteId,
  open,
  onOpenChange,
  beforePublish,
  onPublished,
}: PublishChangesDialogProps) {
  const queryClient = useQueryClient()
  const { data: drafts, isLoading, isError, error } = useBuilderDrafts(siteId)
  const [selectedPages, setSelectedPages] = useState<string[]>([])
  const [publishNavbar, setPublishNavbar] = useState(false)
  const initializedForOpenRef = useRef(false)

  const pages = drafts?.pages ?? []
  const hasNavbarDraft = drafts?.navbarFooter?.isDraft === true
  const hadNavbarDraftRef = useRef(false)

  useEffect(() => {
    if (!open) {
      initializedForOpenRef.current = false
      hadNavbarDraftRef.current = false
      return
    }
    if (!drafts) return

    if (!initializedForOpenRef.current) {
      initializedForOpenRef.current = true
      setSelectedPages(drafts.pages.map((page) => page._id))
      setPublishNavbar(hasNavbarDraft)
      hadNavbarDraftRef.current = hasNavbarDraft
      return
    }

    // Navbar draft can appear after open (first fetch or save invalidation).
    if (hasNavbarDraft && !hadNavbarDraftRef.current) {
      setPublishNavbar(true)
    }
    hadNavbarDraftRef.current = hasNavbarDraft
  }, [open, drafts, hasNavbarDraft])

  const publish = useMutation({
    mutationFn: async () => {
      await beforePublish?.()
      return publishBuilderPages(siteId, selectedPages, {
        publishNavbar,
      })
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.builder.drafts(siteId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.builder.navbarFooter(siteId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.builder.pages(siteId) }),
        queryClient.invalidateQueries({ queryKey: ['builder-page', siteId] }),
      ])
      toast.success('Published')
      onOpenChange(false)
      onPublished?.()
    },
    onError: (publishError) => {
      toast.error(apiErrorMessage(publishError, 'Failed to publish'))
    },
  })

  const publishing = publish.isPending
  const canPublish = selectedPages.length > 0 || (hasNavbarDraft && publishNavbar)

  const handleOpenChange = (next: boolean) => {
    if (publishing) return
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={!publishing}
        className="sm:max-w-md"
        onEscapeKeyDown={(event) => {
          if (publishing) event.preventDefault()
        }}
        onInteractOutside={(event) => {
          if (publishing) event.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>Publish Changes</DialogTitle>
          <DialogDescription>
            Choose which unpublished drafts to publish to your live site.
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            Loading drafts…
          </div>
        ) : isError && !drafts ? (
          <p className="text-sm text-muted-foreground">
            {apiErrorMessage(error, 'Failed to load drafts')}
          </p>
        ) : pages.length === 0 && !hasNavbarDraft ? (
          <p className="text-sm text-muted-foreground">No unpublished drafts.</p>
        ) : (
          <div className="space-y-3">
            {pages.map((page) => {
              const checked = selectedPages.includes(page._id)
              return (
                <Label
                  key={page._id}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 font-normal"
                >
                  <Checkbox
                    checked={checked}
                    disabled={publishing}
                    onCheckedChange={(value) => {
                      setSelectedPages((prev) =>
                        value
                          ? [...prev, page._id]
                          : prev.filter((id) => id !== page._id),
                      )
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      {page.name || page.slug || page._id}
                    </span>
                    {page.pageType ? (
                      <span className="block text-xs text-muted-foreground">
                        {page.pageType}
                      </span>
                    ) : null}
                  </span>
                </Label>
              )
            })}
            {hasNavbarDraft ? (
              <Label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 font-normal">
                <Checkbox
                  checked={publishNavbar}
                  disabled={publishing}
                  onCheckedChange={(value) => setPublishNavbar(value === true)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Navbar & Footer</span>
                  <span className="block text-xs text-muted-foreground">Site chrome</span>
                </span>
              </Label>
            ) : null}
          </div>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={publishing}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!canPublish || isLoading}
            loading={publishing}
            onClick={() => publish.mutate()}
          >
            Publish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

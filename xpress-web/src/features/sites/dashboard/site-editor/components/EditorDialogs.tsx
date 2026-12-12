import { useEffect, useState } from 'react'
import { CopyIcon, ExternalLinkIcon, Loader2Icon, KeyboardIcon } from 'lucide-react'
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
import { env } from '@/config/env'
import { createBuilderPreviewOpen } from '@/features/sites/api/site-builder.api'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useSiteEditor } from '../context/SiteEditorContext'
import { usePreviewOtp } from '../hooks/usePreviewOtp'
import { PreviewEnterCodeDialog } from './PreviewSecondaryDeviceDialogs'

export function PreviewDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { site } = useSiteDashboardContext()
  const { siteId, selectedPage, flushPendingSave } = useSiteEditor()
  const [shareUrl, setShareUrl] = useState('')
  const [openUrl, setOpenUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [enterCodeOpen, setEnterCodeOpen] = useState(false)
  const previewOtp = usePreviewOtp({ active: open, siteId })
  const path = selectedPage?.slug ? `/${selectedPage.slug}` : '/'
  const claimBlockedReason =
    site.ecommerceEnabled === false ? 'Preview is not available on business sites.' : null

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        await flushPendingSave()
        const openPreview = await createBuilderPreviewOpen(siteId, path)
        if (cancelled) return
        setShareUrl(openPreview.shareUrl)
        setOpenUrl(openPreview.openUrl)
      } catch (error) {
        if (!cancelled) {
          console.error(error)
          toast.error(error instanceof Error ? error.message : 'Failed to create preview')
          onOpenChange(false)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, siteId, path])

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Preview</DialogTitle>
            <DialogDescription>
              Share this preview link. It opens your staging draft with a one-time gate.
            </DialogDescription>
          </DialogHeader>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" />
              Creating preview…
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Preview URL
                </p>
                <div className="flex gap-2">
                  <Input readOnly value={shareUrl} />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Copy preview URL"
                    disabled={!shareUrl}
                    onClick={async () => {
                      await navigator.clipboard.writeText(shareUrl)
                      toast.success('Copied preview URL')
                    }}
                  >
                    <CopyIcon className="size-4" />
                  </Button>
                </div>
              </div>

              {previewOtp ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Gate OTP
                  </p>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-left"
                    onClick={async () => {
                      await navigator.clipboard.writeText(previewOtp)
                      toast.success('Copied OTP')
                    }}
                  >
                    <span className="font-mono text-lg tracking-[0.35em]">{previewOtp}</span>
                    <CopyIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  </button>
                  <p className="text-xs text-muted-foreground">Tap to copy. Required to open the gated link.</p>
                </div>
              ) : null}

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Or preview on a secondary device
                </p>
                {claimBlockedReason ? (
                  <p className="text-sm text-muted-foreground">{claimBlockedReason}</p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Open {env.VITE_BASE_DOMAIN}/live on another screen, then enter the code shown
                      there.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onOpenChange(false)
                        setEnterCodeOpen(true)
                      }}
                    >
                      <KeyboardIcon className="size-4" />
                      Enter code
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button
              type="button"
              disabled={!openUrl || loading}
              onClick={() => {
                window.open(openUrl, '_blank', 'noopener,noreferrer')
              }}
            >
              <ExternalLinkIcon className="size-4" />
              Visit link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PreviewEnterCodeDialog
        open={enterCodeOpen}
        onOpenChange={setEnterCodeOpen}
        siteId={siteId}
        path={path}
      />
    </>
  )
}

export function ExitDraftDialog({
  open,
  onOpenChange,
  onSaveDraft,
  onDiscard,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaveDraft: () => void
  onDiscard: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Unpublished changes</DialogTitle>
          <DialogDescription>
            You have unpublished drafts (pages and/or navbar & footer). Save them, or discard
            unpublished changes before leaving.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Keep editing
          </Button>
          <div className="flex flex-1 gap-2 sm:flex-none">
            <Button
              type="button"
              variant="destructive"
              className="flex-1 sm:flex-none"
              onClick={() => {
                onDiscard()
                onOpenChange(false)
              }}
            >
              Discard
            </Button>
            <Button
              type="button"
              className="flex-1 sm:flex-none"
              onClick={() => {
                onSaveDraft()
                onOpenChange(false)
              }}
            >
              Save as Draft
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

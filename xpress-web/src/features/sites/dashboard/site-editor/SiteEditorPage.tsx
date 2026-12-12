import { useEffect, useState } from 'react'
import { EyeIcon, Loader2Icon, RocketIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { registerAllBlocks } from './blocks/registerAllBlocks'
import { SiteEditorProvider, useSiteEditor } from './context/SiteEditorContext'
import { BlockCatalogueDialog } from './components/BlockCatalogueDialog'
import { BlockList } from './components/BlockList'
import {
  ExitDraftDialog,
  PreviewDialog,
} from './components/EditorDialogs'
import { PublishChangesDialog } from './components/PublishChangesDialog'
import { EditorToolbar } from './components/EditorToolbar'
import { ImageDeviceToolbar } from './components/ImageDeviceToolbar'
import { LivePreviewPane } from './components/LivePreviewPane'
import { PreviewRecenterControl } from './components/PreviewRecenterControl'
import { EditorPanels } from './panels/EditorPanels'

registerAllBlocks()

function SiteEditorWorkspace({ siteId, siteName }: { siteId: string; siteName: string }) {
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const {
    dirty,
    loading,
    loadError,
    insertBlock,
    flushPendingSave,
    discardChanges,
    saving,
    refresh,
    previewConnected,
    needsRecenter,
    recenterPreview,
    nudgePreview,
    setPreviewCanvasElement,
    onPreviewCanvasScroll,
  } = useSiteEditor()

  const [catalogueOpen, setCatalogueOpen] = useState(false)
  const [insertAt, setInsertAt] = useState(0)
  const [publishOpen, setPublishOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [exitOpen, setExitOpen] = useState(false)

  const leave = () => navigate(siteDesignPath(slug))

  const handleClose = () => {
    if (dirty) {
      setExitOpen(true)
      return
    }
    leave()
  }

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-white">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button type="button" variant="ghost" size="icon" aria-label="Close editor" onClick={handleClose}>
            <XIcon className="size-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold">Site Editor</h1>
            <p className="truncate text-xs text-muted-foreground">
              {siteName}
              {saving ? ' · Saving…' : dirty ? ' · Unpublished changes' : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)}>
            <EyeIcon className="size-4" />
            Preview
          </Button>
          <Button type="button" disabled={!dirty} onClick={() => setPublishOpen(true)}>
            <RocketIcon className="size-4" />
            Publish
          </Button>
        </div>
      </header>

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" />
          Loading editor…
        </div>
      ) : loadError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="text-sm font-medium">Couldn’t load the editor</p>
          <p className="text-sm text-muted-foreground">{loadError}</p>
          <Button type="button" variant="outline" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="hidden min-h-0 border-r border-border lg:block">
            <LivePreviewPane />
          </section>
          <section className="relative flex min-h-0 flex-col">
            <EditorToolbar />
            <ImageDeviceToolbar className="lg:hidden" />
            <div
              ref={setPreviewCanvasElement}
              className="min-h-0 flex-1 overflow-y-auto bg-muted p-4 lg:px-6"
              onScroll={(event) => onPreviewCanvasScroll(event.currentTarget.scrollTop)}
            >
              <BlockList
                onAddBlock={(atIndex) => {
                  setInsertAt(atIndex)
                  setCatalogueOpen(true)
                }}
              />
            </div>
            {previewConnected ? (
              <PreviewRecenterControl
                showRecenterLabel={needsRecenter}
                onRecenter={recenterPreview}
                onNudgeVelocity={nudgePreview}
              />
            ) : null}
          </section>
        </div>
      )}

      <BlockCatalogueDialog
        open={catalogueOpen}
        onOpenChange={setCatalogueOpen}
        onSelect={(selection) => insertBlock(selection.type, insertAt, selection.data)}
      />
      <PublishChangesDialog
        siteId={siteId}
        open={publishOpen}
        onOpenChange={setPublishOpen}
        beforePublish={flushPendingSave}
        onPublished={() => {
          void refresh()
        }}
      />
      <PreviewDialog open={previewOpen} onOpenChange={setPreviewOpen} />
      <ExitDraftDialog
        open={exitOpen}
        onOpenChange={setExitOpen}
        onSaveDraft={async () => {
          try {
            await flushPendingSave()
            toast.success('Draft saved')
            leave()
          } catch {
            toast.error('Failed to save draft')
          }
        }}
        onDiscard={async () => {
          try {
            await discardChanges()
            toast.message('Changes discarded')
            leave()
          } catch {
            toast.error('Failed to discard drafts')
          }
        }}
      />
      <EditorPanels />
    </div>
  )
}

const SiteEditorPage = () => {
  const { site } = useSiteDashboardContext()
  usePageTitle(`Edit Website · ${site.name}`)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  return (
    <SiteEditorProvider siteId={site.siteId}>
      <SiteEditorWorkspace siteId={site.siteId} siteName={site.name} />
    </SiteEditorProvider>
  )
}

export default SiteEditorPage

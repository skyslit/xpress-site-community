import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ExternalLinkIcon,
  Loader2Icon,
  MonitorIcon,
  MonitorSmartphoneIcon,
  SmartphoneIcon,
  TabletIcon,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { createBuilderPreviewOpen } from '@/features/sites/api/site-builder.api'
import { useSiteEditor } from '../context/SiteEditorContext'
import {
  imageDeviceModeToPreviewSize,
  previewSizeToImageDeviceMode,
  type PreviewSize,
} from '../lib/image-device'

const EMBED_TIMEOUT_MS = 12_000

type PreviewSizeConfig = {
  width: number
  height: number
  label: string
  icon: LucideIcon
}

const PREVIEW_SIZES: Record<PreviewSize, PreviewSizeConfig> = {
  SM: { width: 390, height: 844, label: 'Mobile', icon: SmartphoneIcon },
  MD: { width: 820, height: 1180, label: 'Tablet', icon: TabletIcon },
  LG: { width: 1440, height: 900, label: 'Desktop', icon: MonitorIcon },
}

const PREVIEW_SIZE_KEYS = Object.keys(PREVIEW_SIZES) as PreviewSize[]

type PaneStatus = 'minting' | 'loading' | 'ready' | 'error'

export function LivePreviewPane() {
  const {
    siteId,
    selectedPage,
    flushPendingSave,
    previewConnected,
    socketConnected,
    imageDeviceMode,
    setImageDeviceMode,
  } = useSiteEditor()
  const size = imageDeviceModeToPreviewSize(imageDeviceMode)
  const [openUrl, setOpenUrl] = useState('')
  const [status, setStatus] = useState<PaneStatus>('minting')
  const [errorMessage, setErrorMessage] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)
  const paneRef = useRef<HTMLDivElement>(null)
  const [paneSize, setPaneSize] = useState({ width: 0, height: 0 })
  const previewConnectedRef = useRef(previewConnected)
  previewConnectedRef.current = previewConnected
  const statusRef = useRef(status)
  statusRef.current = status
  const lastMintedSiteIdRef = useRef('')
  const forceRemintRef = useRef(false)

  const device = PREVIEW_SIZES[size]
  const pageId = selectedPage?.id
  const pageSlug = selectedPage?.slug
  const hasPage = Boolean(siteId && pageId)

  // Remint on first load / site change / retry. When preview clients are already
  // connected and the iframe is ready, prefer socket navigate (no flash).
  useEffect(() => {
    if (!siteId || !pageId) {
      setOpenUrl('')
      setErrorMessage('')
      return
    }

    const forceRemint = forceRemintRef.current
    forceRemintRef.current = false
    const siteChanged = lastMintedSiteIdRef.current !== siteId
    if (
      !forceRemint &&
      !siteChanged &&
      previewConnectedRef.current &&
      statusRef.current === 'ready'
    ) {
      return
    }

    let cancelled = false
    setStatus('minting')
    setErrorMessage('')
    setOpenUrl('')

    void (async () => {
      try {
        await flushPendingSave()
        const path = pageSlug ? `/${pageSlug}` : '/'
        const { openUrl: nextOpenUrl } = await createBuilderPreviewOpen(siteId, path)
        if (cancelled) return
        setOpenUrl(nextOpenUrl)
        setStatus('loading')
        lastMintedSiteIdRef.current = siteId
      } catch (error) {
        if (cancelled) return
        setOpenUrl('')
        setStatus('error')
        setErrorMessage(error instanceof Error ? error.message : 'Failed to create preview')
      }
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional deps
  }, [siteId, pageId, pageSlug, reloadNonce])

  useLayoutEffect(() => {
    const el = paneRef.current
    if (!el) return

    const update = () => setPaneSize({ width: el.clientWidth, height: el.clientHeight })
    update()

    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!openUrl) return

    const timeoutId = window.setTimeout(() => {
      setStatus((current) => (current === 'loading' ? 'error' : current))
    }, EMBED_TIMEOUT_MS)

    return () => window.clearTimeout(timeoutId)
  }, [openUrl])

  const scale =
    paneSize.width > 0 && paneSize.height > 0
      ? Math.min(paneSize.width / device.width, paneSize.height / device.height, 1)
      : 0

  const errorDetail = errorMessage || 'Preview took too long to load'

  return (
    <div className="flex h-full min-h-0 flex-col bg-muted">
      <div className="flex shrink-0 flex-col border-b border-border bg-white">
        {previewConnected ? (
          <div className="flex items-center justify-center gap-2 border-b border-[#cfe0ff] bg-[#eef4ff] px-3 py-1.5 text-xs font-medium text-[#2f5db5]">
            <span className="size-1.5 rounded-full bg-[#4C80E5]" aria-hidden="true" />
            Connected for preview
          </div>
        ) : !socketConnected ? (
          <div className="flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
            <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            Live preview reconnecting…
          </div>
        ) : null}
        <div className="flex items-center justify-center gap-3 px-3 py-2">
          <TooltipProvider delayDuration={200}>
            <div
              role="group"
              aria-label="Preview size"
              className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
            >
              {PREVIEW_SIZE_KEYS.map((key) => {
                const { label, icon: Icon, width, height } = PREVIEW_SIZES[key]
                const selected = size === key
                return (
                  <Tooltip key={key}>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-pressed={selected}
                        aria-label={`${label} preview (${width}×${height})`}
                        className={cn(
                          'size-8 rounded-md text-muted-foreground shadow-none',
                          selected &&
                            'bg-background text-foreground shadow-sm hover:bg-background hover:text-foreground',
                        )}
                        onClick={() => setImageDeviceMode(previewSizeToImageDeviceMode(key))}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {label} · {width}×{height}
                    </TooltipContent>
                  </Tooltip>
                )
              })}
            </div>
          </TooltipProvider>
          <span className="tabular-nums text-xs text-muted-foreground">
            {device.width}×{device.height}
          </span>
        </div>
      </div>

      <div ref={paneRef} className="relative min-h-0 flex-1 overflow-hidden p-4">
        {!hasPage ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl border border-dashed border-muted-foreground/40 bg-white">
              <MonitorSmartphoneIcon className="size-7 text-muted-foreground" aria-hidden="true" />
            </div>
            <div className="max-w-sm space-y-1">
              <p className="text-base font-semibold text-foreground">No page selected</p>
              <p className="text-sm text-muted-foreground">
                Select a page in the editor to see a live preview here.
              </p>
            </div>
          </div>
        ) : (
          <>
            {openUrl && scale > 0 && (
              <div
                className="absolute overflow-hidden rounded-lg border border-border bg-white shadow-md"
                style={{
                  width: device.width * scale,
                  height: device.height * scale,
                  left: '50%',
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <iframe
                  title="Site preview"
                  src={openUrl}
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  className={cn(
                    'origin-top-left border-0 bg-white',
                    status !== 'ready' && 'invisible',
                  )}
                  style={{
                    width: device.width,
                    height: device.height,
                    transform: `scale(${scale})`,
                  }}
                  onLoad={() =>
                    setStatus((current) => (current === 'loading' ? 'ready' : current))
                  }
                />
              </div>
            )}

            {(status === 'minting' || status === 'loading') && (
              <div className="absolute inset-0 z-10 flex items-center justify-center">
                <div className="flex items-center gap-2 rounded-lg bg-white/90 px-4 py-3 text-sm text-muted-foreground shadow-sm">
                  <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
                  {status === 'minting' ? 'Creating preview…' : 'Loading preview…'}
                </div>
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 px-4 text-center">
                <p className="text-sm font-medium text-foreground">Preview unavailable</p>
                <p className="max-w-sm text-sm text-muted-foreground">{errorDetail}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      forceRemintRef.current = true
                      setReloadNonce((n) => n + 1)
                    }}
                  >
                    Retry
                  </Button>
                  {openUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(openUrl, '_blank', 'noopener,noreferrer')}
                    >
                      <ExternalLinkIcon className="size-4" aria-hidden="true" />
                      Open in new tab
                    </Button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

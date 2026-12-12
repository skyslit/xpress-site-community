import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ExternalLinkIcon, Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'

const DESKTOP_WIDTH = 1280
const DESKTOP_HEIGHT = 800
const EMBED_TIMEOUT_MS = 12_000

type PreviewStatus = 'loading' | 'ready' | 'fallback'

type StorefrontBrowserPreviewProps = {
  previewUrl: string | null
}

/** Scaled desktop iframe inside a browser chrome frame. */
export const StorefrontBrowserPreview = ({ previewUrl }: StorefrontBrowserPreviewProps) => {
  const paneRef = useRef<HTMLDivElement>(null)
  const [paneWidth, setPaneWidth] = useState(0)
  const [iframeKey, setIframeKey] = useState(0)
  const [status, setStatus] = useState<PreviewStatus>('loading')

  useLayoutEffect(() => {
    const el = paneRef.current
    if (!el) return

    const update = () => setPaneWidth(el.clientWidth)
    update()

    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!previewUrl) return

    setStatus('loading')
    const timeoutId = window.setTimeout(() => {
      setStatus((current) => (current === 'loading' ? 'fallback' : current))
    }, EMBED_TIMEOUT_MS)

    return () => window.clearTimeout(timeoutId)
  }, [previewUrl, iframeKey])

  const scale = paneWidth > 0 ? paneWidth / DESKTOP_WIDTH : 0
  const displayHost = previewUrl ? new URL(previewUrl).host : null

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b border-border bg-muted/50 px-3 py-2">
        <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-[#FF5F57]" />
          <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
          <span className="size-2.5 rounded-full bg-[#28C840]" />
        </div>
        <div className="min-w-0 flex-1 truncate rounded-md border border-border bg-background px-2.5 py-1 text-center text-xs text-muted-foreground">
          {displayHost ?? '—'}
        </div>
      </div>

      <div
        ref={paneRef}
        className="relative aspect-16/10 w-full overflow-hidden bg-background"
      >
        {!previewUrl ? (
          <div className="flex h-full items-center justify-center px-4 text-sm text-muted-foreground">
            No site URL available
          </div>
        ) : (
          <>
            {scale > 0 ? (
              <>
                <iframe
                  key={`${previewUrl}-${iframeKey}`}
                  title="Site preview"
                  src={previewUrl}
                  tabIndex={-1}
                  className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-background"
                  style={{
                    width: DESKTOP_WIDTH,
                    height: DESKTOP_HEIGHT,
                    transform: `scale(${scale})`,
                  }}
                  sandbox="allow-scripts allow-same-origin"
                  onLoad={() =>
                    setStatus((current) =>
                      current === 'loading' ? 'ready' : current,
                    )
                  }
                />
                {/* Cover the iframe’s native scrollbar without widening layout (which crops content). */}
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 z-[1] w-3 bg-background"
                  aria-hidden="true"
                />
              </>
            ) : null}

            {status === 'loading' ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-background">
                <Loader2Icon
                  className="size-5 animate-spin text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="sr-only">Loading preview</span>
              </div>
            ) : null}

            {status === 'fallback' ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background px-4 text-center">
                <p className="text-sm text-muted-foreground">Preview unavailable</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIframeKey((key) => key + 1)}
                  >
                    Retry
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      window.open(previewUrl, '_blank', 'noopener,noreferrer')
                    }
                  >
                    <ExternalLinkIcon aria-hidden="true" />
                    Open live site
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

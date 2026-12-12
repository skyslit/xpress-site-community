import { useEffect, useState } from 'react'
import { ExternalLinkIcon, Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Matches Expo site-design phone mockup (200×400 @ ~0.533 of 375px). */
const FRAME_WIDTH = 200
const FRAME_HEIGHT = 400
const MOBILE_WIDTH = 375
const MOBILE_HEIGHT = Math.round(FRAME_HEIGHT / (FRAME_WIDTH / MOBILE_WIDTH))
const SCALE = FRAME_WIDTH / MOBILE_WIDTH
const EMBED_TIMEOUT_MS = 12_000

type PreviewStatus = 'loading' | 'ready' | 'fallback'

type StorefrontPhonePreviewProps = {
  previewUrl: string | null
}

/** Scaled mobile iframe inside a phone-sized mockup frame. */
export const StorefrontPhonePreview = ({ previewUrl }: StorefrontPhonePreviewProps) => {
  const [iframeKey, setIframeKey] = useState(0)
  const [status, setStatus] = useState<PreviewStatus>('loading')

  useEffect(() => {
    if (!previewUrl) return

    setStatus('loading')
    const timeoutId = window.setTimeout(() => {
      setStatus((current) => (current === 'loading' ? 'fallback' : current))
    }, EMBED_TIMEOUT_MS)

    return () => window.clearTimeout(timeoutId)
  }, [previewUrl, iframeKey])

  return (
    <div className="flex justify-center">
      <div
        className="relative overflow-hidden rounded-3xl bg-white shadow-[0_16px_36px_rgba(0,0,0,0.35)]"
        style={{ width: FRAME_WIDTH, height: FRAME_HEIGHT }}
      >
        {!previewUrl ? (
          <div className="flex h-full items-center justify-center bg-[#F5F5F5] px-4 text-center text-sm text-[#8E8E93]">
            No site URL available
          </div>
        ) : (
          <>
            <iframe
              key={`${previewUrl}-${iframeKey}`}
              title="Site preview"
              src={previewUrl}
              className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white"
              style={{
                width: MOBILE_WIDTH,
                height: MOBILE_HEIGHT,
                transform: `scale(${SCALE})`,
              }}
              sandbox="allow-scripts allow-same-origin"
              onLoad={() =>
                setStatus((current) => (current === 'loading' ? 'ready' : current))
              }
            />
            <div className="absolute inset-0 z-1" aria-hidden="true" />

            {status === 'loading' ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-white">
                <Loader2Icon
                  className="size-5 animate-spin text-[#8B5CF6]"
                  aria-hidden="true"
                />
                <span className="sr-only">Loading preview</span>
              </div>
            ) : null}

            {status === 'fallback' ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-white px-4 text-center">
                <p className="text-sm text-[#8E8E93]">Preview unavailable</p>
                <div className="flex flex-col items-center gap-2">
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

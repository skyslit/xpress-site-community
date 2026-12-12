import {
  preferSiteVideoQuality,
  resolveSiteVideoUrl,
  type SiteVideoSources,
} from './resolve-site-video-url'

/**
 * Bind CDN src on every `[data-site-video]` element.
 * Quality from viewport; muted from `data-video-muted="true"`.
 * Also wires PDP play overlays (`[data-product-video-play]`) when present.
 */
export function initSiteVideos(): void {
  const quality = preferSiteVideoQuality()
  document.querySelectorAll<HTMLVideoElement>('[data-site-video]').forEach((video) => {
    const playBtn = video.parentElement?.querySelector<HTMLElement>(
      '[data-product-video-play]',
    )

    let url: string | null = null
    const raw = video.getAttribute('data-video-sources')
    if (raw) {
      try {
        const sources = JSON.parse(raw) as SiteVideoSources
        const muted = video.getAttribute('data-video-muted') === 'true'
        url = resolveSiteVideoUrl({ sources, muted, quality })
        if (url) {
          if (video.getAttribute('src') !== url) {
            video.src = url
          }
          video.muted = muted
        }
      } catch {
        // Invalid data-video-sources JSON
      }
    }

    if (!url) {
      playBtn?.classList.add('hidden')
      return
    }

    if (!playBtn || playBtn.dataset.playBound === 'true') return
    playBtn.dataset.playBound = 'true'
    playBtn.addEventListener('click', () => {
      playBtn.classList.add('hidden')
      video.controls = true
      void video.play()
    })
  })

  initProductYoutubeFacades()
}

/**
 * Poster stays in the DOM; play appends an iframe on top.
 * Slide change can remove the iframe and show the play button again.
 */
function initProductYoutubeFacades(): void {
  document.querySelectorAll<HTMLElement>('[data-product-youtube]').forEach((wrap) => {
    const playBtn = wrap.querySelector<HTMLElement>('[data-product-youtube-play]')
    const embedUrl = wrap.getAttribute('data-youtube-embed')
    if (!playBtn || !embedUrl || playBtn.dataset.playBound === 'true') return

    playBtn.dataset.playBound = 'true'
    playBtn.addEventListener('click', () => {
      playBtn.classList.add('hidden')
      const iframe = document.createElement('iframe')
      iframe.src = `${embedUrl}&autoplay=1`
      iframe.title = 'YouTube video'
      iframe.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
      iframe.allowFullscreen = true
      iframe.className = 'absolute inset-0 h-full w-full border-0'
      wrap.appendChild(iframe)
    })
  })
}

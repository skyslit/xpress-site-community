import { getSocket } from '@/lib/socket'

let editorPreviewEmitTimer: ReturnType<typeof setTimeout> | null = null

export function emitEditorPreviewUpdate(siteId: string, pageId: string) {
  if (editorPreviewEmitTimer) {
    clearTimeout(editorPreviewEmitTimer)
  }
  editorPreviewEmitTimer = setTimeout(() => {
    editorPreviewEmitTimer = null
    getSocket().emit('editor-preview-update', { siteId, pageId })
  }, 300)
}

export function emitEditorPreviewScroll(
  siteId: string,
  pageId: string,
  blockId: string | null,
  options?: { follow?: boolean },
) {
  if (!siteId || !pageId) return
  getSocket().emit('editor-preview-scroll', {
    siteId,
    pageId,
    blockId,
    scrollToTop: !blockId,
    follow: !!options?.follow,
  })
}

export function emitEditorPreviewNavigate(siteId: string, path: string) {
  if (!siteId || !path) return
  getSocket().emit('editor-preview-navigate', { siteId, path })
}

const NUDGE_THROTTLE_MS = 50
let lastNudgeEmitAt = 0
let pendingNudge: { siteId: string; velocityY: number } | null = null
let nudgeFlushTimer: ReturnType<typeof setTimeout> | null = null

function sendEditorPreviewNudge(siteId: string, velocityY: number) {
  lastNudgeEmitAt = Date.now()
  pendingNudge = null
  getSocket().emit('editor-preview-nudge', { siteId, velocityY })
}

export function emitEditorPreviewNudge(siteId: string, velocityY: number) {
  if (!siteId) return

  if (velocityY === 0) {
    if (nudgeFlushTimer) {
      clearTimeout(nudgeFlushTimer)
      nudgeFlushTimer = null
    }
    sendEditorPreviewNudge(siteId, 0)
    return
  }

  const elapsed = Date.now() - lastNudgeEmitAt
  if (elapsed >= NUDGE_THROTTLE_MS) {
    if (nudgeFlushTimer) {
      clearTimeout(nudgeFlushTimer)
      nudgeFlushTimer = null
    }
    sendEditorPreviewNudge(siteId, velocityY)
    return
  }

  pendingNudge = { siteId, velocityY }
  if (!nudgeFlushTimer) {
    nudgeFlushTimer = setTimeout(() => {
      nudgeFlushTimer = null
      if (pendingNudge) {
        sendEditorPreviewNudge(pendingNudge.siteId, pendingNudge.velocityY)
      }
    }, NUDGE_THROTTLE_MS - elapsed)
  }
}

export function editorPreviewRoom(siteId: string) {
  return `editor-preview:${siteId}`
}

export function clearEditorPreviewEmitTimers() {
  if (editorPreviewEmitTimer) {
    clearTimeout(editorPreviewEmitTimer)
    editorPreviewEmitTimer = null
  }
  if (nudgeFlushTimer) {
    clearTimeout(nudgeFlushTimer)
    nudgeFlushTimer = null
  }
  pendingNudge = null
}

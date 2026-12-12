const KEY = 'xpress:chunk-reload'

export const isChunkLoadError = (error: unknown): boolean => {
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return /dynamically imported module|loading chunk|ChunkLoadError|module script failed/i.test(msg)
}

export const reloadOnceForStaleChunk = (): void => {
  if (sessionStorage.getItem(KEY)) return
  sessionStorage.setItem(KEY, '1')
  window.location.reload()
}

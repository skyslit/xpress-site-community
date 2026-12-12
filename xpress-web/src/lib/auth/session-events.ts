/**
 * Lets the HTTP layer tell the app that the session is gone without importing
 * React, the router, or the query client. The app registers a handler at boot.
 */
type Handler = () => void

let handler: Handler | null = null

export const setSessionExpiredHandler = (next: Handler | null) => {
  handler = next
}

export const notifySessionExpired = () => {
  handler?.()
}

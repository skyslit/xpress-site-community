import {
  fetchPaymentIntegrationConnectUrl,
  fetchPaymentIntegrationStatus,
} from '@/features/sites/api/payment-methods.api'
import type { PluginConnectionStatus } from '@/features/sites/api/payment-methods.schemas'
import { ApiError } from '@/lib/http/errors'

const POPUP_WIDTH = 520
const POPUP_HEIGHT = 720
const POLL_MS = 1500

const openCenteredPopup = (url: string): Window | null => {
  const dualScreenLeft = window.screenLeft ?? window.screenX ?? 0
  const dualScreenTop = window.screenTop ?? window.screenY ?? 0
  const width =
    window.innerWidth
    ?? document.documentElement.clientWidth
    ?? screen.width
  const height =
    window.innerHeight
    ?? document.documentElement.clientHeight
    ?? screen.height
  const left = Math.max(0, dualScreenLeft + (width - POPUP_WIDTH) / 2)
  const top = Math.max(0, dualScreenTop + (height - POPUP_HEIGHT) / 2)
  return window.open(
    url,
    'payment-plugin-connect',
    `scrollbars=yes,width=${POPUP_WIDTH},height=${POPUP_HEIGHT},top=${top},left=${left}`,
  )
}

/**
 * Opens plugin connect UI and polls status until newly connected or the popup closes.
 * Reconnect (already connected) waits for the popup to close instead of auto-closing.
 */
export const connectPaymentPlugin = async (
  siteId: string,
  methodId: string,
): Promise<PluginConnectionStatus> => {
  const baseline = await fetchPaymentIntegrationStatus(siteId, methodId)
  const wasConnected = baseline.known && baseline.connected

  const url = await fetchPaymentIntegrationConnectUrl(siteId, methodId)
  const popup = openCenteredPopup(url)

  if (!popup) {
    const message = 'Popup blocked. Allow popups for this site and try again.'
    throw new ApiError(message, 400, message)
  }

  return new Promise<PluginConnectionStatus>((resolve) => {
    let settled = false

    const finish = async () => {
      if (settled) return
      settled = true
      window.clearInterval(timer)
      if (!popup.closed) popup.close()
      resolve(await fetchPaymentIntegrationStatus(siteId, methodId))
    }

    const timer = window.setInterval(() => {
      if (popup.closed) {
        void finish()
        return
      }

      if (wasConnected) return

      void fetchPaymentIntegrationStatus(siteId, methodId).then((status) => {
        if (status.known && status.connected) {
          void finish()
        }
      })
    }, POLL_MS)
  })
}

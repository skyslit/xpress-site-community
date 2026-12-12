import { AUTH_CHANNEL, STORAGE_KEYS } from '@/config/constants'
import { markLoggingOut } from './logout-intent'

export type AuthBroadcast = { type: 'signed-in' } | { type: 'signed-out' }

type Listener = (message: AuthBroadcast) => void

const listeners = new Set<Listener>()

const notify = (message: AuthBroadcast) => {
  if (message.type === 'signed-out') {
    markLoggingOut()
  }
  listeners.forEach((listener) => listener(message))
}

const channel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(AUTH_CHANNEL) : null

channel?.addEventListener('message', (event: MessageEvent<AuthBroadcast>) => {
  notify(event.data)
})

/**
 * Fallback for browsers without BroadcastChannel: a refresh token vanishing from
 * localStorage in another tab means that tab signed out.
 */
if (typeof window !== 'undefined' && !channel) {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEYS.refreshToken) return

    const message: AuthBroadcast = event.newValue ? { type: 'signed-in' } : { type: 'signed-out' }
    notify(message)
  })
}

export const broadcastAuth = (message: AuthBroadcast) => {
  if (channel) {
    channel.postMessage(message)
    return
  }

  notify(message)
}

export const onAuthBroadcast = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

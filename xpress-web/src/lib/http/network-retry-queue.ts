import axios, { type AxiosResponse } from 'axios'
import { TIMINGS } from '@/config/constants'
import { toApiError } from './errors'

type NetworkQueueEntry = {
  retry: () => Promise<AxiosResponse>
  resolve: (value: AxiosResponse) => void
  reject: (reason: unknown) => void
  attempts: number
}

type OnlineWaiter = {
  resolve: () => void
  reject: (reason: unknown) => void
}

let networkQueue: NetworkQueueEntry[] = []
let isOffline = false
let isProcessingNetworkQueue = false
let queueGeneration = 0
let onlineWaiters: OnlineWaiter[] = []
let offlineListener: ((offline: boolean) => void) | null = null
let wakeDelay: (() => void) | null = null

const delay = (ms: number) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      wakeDelay = null
      resolve()
    }, ms)

    wakeDelay = () => {
      clearTimeout(timer)
      wakeDelay = null
      resolve()
    }
  })

const backoffMs = (attempts: number) => {
  const exp = Math.min(
    TIMINGS.networkRetryBaseDelayMs * 2 ** (attempts - 1),
    TIMINGS.networkRetryMaxDelayMs,
  )
  return exp + Math.floor(Math.random() * (TIMINGS.networkRetryJitterMs + 1))
}

export const isNetworkError = (error: unknown): boolean => {
  if (!axios.isAxiosError(error)) return false
  if (error.response) return false
  const code = error.code
  if (code === 'ERR_NETWORK' || code === 'ECONNABORTED' || code === 'ETIMEDOUT') return true
  return error.message === 'Network Error'
}

const updateOfflineState = (offline: boolean) => {
  if (isOffline === offline) return
  isOffline = offline
  offlineListener?.(offline)
  if (!offline) {
    const waiters = onlineWaiters
    onlineWaiters = []
    waiters.forEach(({ resolve }) => resolve())
  }
}

export const setOfflineListener = (listener: ((offline: boolean) => void) | null) => {
  offlineListener = listener
  listener?.(isOffline)
}

export const waitUntilOnline = (): Promise<void> => {
  if (!isOffline) return Promise.resolve()
  return new Promise((resolve, reject) => {
    onlineWaiters.push({ resolve, reject })
  })
}

export const enqueueForRetry = (retry: () => Promise<AxiosResponse>): Promise<AxiosResponse> => {
  return new Promise((resolve, reject) => {
    networkQueue.push({ retry, resolve, reject, attempts: 0 })
    updateOfflineState(true)
    void processNetworkQueue()
  })
}

const processNetworkQueue = async () => {
  if (isProcessingNetworkQueue) return
  isProcessingNetworkQueue = true
  const generation = queueGeneration

  try {
    while (networkQueue.length > 0) {
      if (generation !== queueGeneration) return

      const entry = networkQueue[0]
      try {
        const response = await entry.retry()
        if (generation !== queueGeneration) return
        networkQueue.shift()
        entry.resolve(response)
      } catch (error) {
        if (generation !== queueGeneration) return

        if (isNetworkError(error)) {
          entry.attempts += 1
          if (entry.attempts >= TIMINGS.networkRetryMaxAttempts) {
            networkQueue.shift()
            entry.reject(toApiError(error))
            continue
          }
          await delay(backoffMs(entry.attempts))
          continue
        }

        networkQueue.shift()
        entry.reject(toApiError(error))
      }
    }
  } finally {
    isProcessingNetworkQueue = false
    // Re-enter if work remains (e.g. enqueue landed during a clear generation bump).
    if (networkQueue.length > 0) {
      void processNetworkQueue()
    } else if (generation === queueGeneration) {
      updateOfflineState(false)
    }
  }
}

export const clearNetworkRetryQueue = (reason = new Error('Network queue cleared')): void => {
  queueGeneration += 1
  wakeDelay?.()

  const pending = networkQueue
  networkQueue = []
  pending.forEach(({ reject }) => reject(reason))

  const waiters = onlineWaiters
  onlineWaiters = []
  waiters.forEach(({ reject }) => reject(reason))

  updateOfflineState(false)
}

window.addEventListener('online', () => wakeDelay?.())


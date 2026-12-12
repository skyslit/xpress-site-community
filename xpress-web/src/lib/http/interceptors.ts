import axios, { type AxiosInstance } from 'axios'
import { getAccessToken, getUserId, clearTokens } from '@/lib/auth/token-store'
import { notifySessionExpired } from '@/lib/auth/session-events'
import { refreshAccessToken, stopSessionTimers } from './refresh'
import { toApiError } from './errors'
import { enqueueForRetry, isNetworkError, waitUntilOnline } from './network-retry-queue'

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** Opts a request out of the refresh dance, e.g. logout. */
    _skipAuthRefresh?: boolean
  }

  export interface InternalAxiosRequestConfig {
    /** Guarantees a request is only ever replayed once after a refresh. */
    _retried?: boolean
    _skipAuthRefresh?: boolean
    /** Set when the network queue is replaying this request — do not re-enqueue. */
    _networkQueueRetry?: boolean
  }
}

export const attachInterceptors = (client: AxiosInstance) => {
  client.interceptors.request.use(async (config) => {
    if (!config._networkQueueRetry) {
      try {
        await waitUntilOnline()
      } catch (error) {
        return Promise.reject(toApiError(error))
      }
    }

    const token = getAccessToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    // POST /auth/v1/logout rejects with 401 unless the user id is echoed back.
    const userId = getUserId()
    if (userId) {
      config.headers['x-user-id'] = userId
    }

    // Let the runtime set multipart boundary; default JSON Content-Type breaks multer.
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      config.headers.delete('Content-Type')
    }

    return config
  })

  client.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (!axios.isAxiosError(error)) {
        return Promise.reject(toApiError(error))
      }

      const config = error.config

      if (isNetworkError(error) && config) {
        // Queue processor retries must reject here — re-enqueueing deadlocks the processor.
        if (config._networkQueueRetry) {
          return Promise.reject(error)
        }

        return enqueueForRetry(() => {
          config._networkQueueRetry = true
          return client(config)
        })
      }

      const isAuthFailure = error.response?.status === 401

      if (!config || !isAuthFailure || config._retried || config._skipAuthRefresh) {
        return Promise.reject(toApiError(error))
      }

      config._retried = true

      const token = await refreshAccessToken()

      if (!token) {
        clearTokens()
        stopSessionTimers()
        notifySessionExpired()
        return Promise.reject(toApiError(error))
      }

      return client(config)
    },
  )
}

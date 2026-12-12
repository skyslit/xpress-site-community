import axios from 'axios'
import { apiBaseUrl } from '@/config/env'
import { TIMINGS } from '@/config/constants'
import { attachInterceptors } from './interceptors'

/**
 * withCredentials stays off: xpress-api-server runs `cors()` with credentials
 * disabled, so cookies would be dropped anyway. Auth rides on the bearer header.
 */
export const client = axios.create({
  baseURL: apiBaseUrl,
  timeout: TIMINGS.requestTimeoutMs,
  headers: { 'Content-Type': 'application/json' },
})

attachInterceptors(client)

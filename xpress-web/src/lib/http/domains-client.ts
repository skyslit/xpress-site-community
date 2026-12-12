import axios from 'axios'
import { TIMINGS } from '@/config/constants'
import { getBaseDomain } from '@/lib/get-base-domain'
import { attachInterceptors } from './interceptors'

export const getDomainsBaseUrl = () => `https://domains.${getBaseDomain()}`

export const domainsClient = axios.create({
  baseURL: getDomainsBaseUrl(),
  timeout: TIMINGS.requestTimeoutMs,
  headers: { 'Content-Type': 'application/json' },
})

attachInterceptors(domainsClient)

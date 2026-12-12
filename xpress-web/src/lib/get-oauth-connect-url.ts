import { apiBaseUrl } from '@/config/env'

export const getMetaCatalogConnectUrl = (siteId: string, redirectUri: string): string => {
  const params = new URLSearchParams({ redirectUri, siteId })
  return `${apiBaseUrl}/meta-catalog/connect?${params.toString()}`
}

export const getGoogleMerchantConnectUrl = (siteId: string, redirectUri: string): string => {
  const params = new URLSearchParams({ redirectUri, siteId })
  return `${apiBaseUrl}/google-merchant/connect?${params.toString()}`
}

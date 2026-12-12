import { env } from '@/config/env'
import { getBaseDomain } from '@/lib/get-base-domain'

/**
 * Origin (and path) public media is served from: VITE_PUBLIC_ASSET_BASE_URL when set
 * (self-hosted local storage serves it from the renderer's /cdn), else https://cdn.{base domain}.
 */
export const getPublicAssetBaseUrl = (): string =>
  env.VITE_PUBLIC_ASSET_BASE_URL || `https://cdn.${getBaseDomain()}`

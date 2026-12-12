import { env } from '@/config/env'

/** Matches Expo `useEnvironment().baseDomain` and api-server `getBaseDomain()`. */
export const getBaseDomain = (): string => env.VITE_BASE_DOMAIN

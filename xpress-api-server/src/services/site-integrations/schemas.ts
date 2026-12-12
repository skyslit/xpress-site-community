import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const ID_INTEGRATION_PROVIDERS = [
  'google_analytics',
  'microsoft_clarity',
  'google_tag_manager',
  'meta_pixel',
  'google_search_console',
  'tawk_to',
  'whatsapp_cloud',
] as const

export type IdIntegrationProvider = (typeof ID_INTEGRATION_PROVIDERS)[number]

export const googleAnalyticsBodySchema = z.object({
  measurementId: z.string().trim().min(1, 'measurementId is required'),
  apiSecret: z.string().trim().optional(),
})

export const microsoftClarityBodySchema = z.object({
  projectId: z.string().trim().min(1, 'projectId is required'),
})

export const googleTagManagerBodySchema = z.object({
  containerId: z.string().trim().min(1, 'containerId is required'),
  environmentId: z.string().trim().optional(),
})

export const metaPixelBodySchema = z.object({
  pixelId: z.string().trim().min(1, 'pixelId is required'),
  accessToken: z.string().trim().optional(),
})

export const googleSearchConsoleBodySchema = z.object({
  verificationToken: z.string().trim().optional(),
})

export const tawkToBodySchema = z.object({
  propertyId: z
    .string()
    .trim()
    .min(1, 'propertyId is required')
    .regex(/^[a-zA-Z0-9]{6,64}$/, 'Invalid propertyId format'),
  widgetId: z
    .string()
    .trim()
    .min(1, 'widgetId is required')
    .regex(/^[a-zA-Z0-9]{6,64}$/, 'Invalid widgetId format'),
})

export const whatsAppCloudBodySchema = z.object({
  enabled: z.boolean(),
})

export const metaCommercePutBodySchema = z.object({
  syncStatus: z.enum(['active', 'inactive']),
  selectedBusinessId: z.string().trim().optional(),
  selectedBusinessName: z.string().trim().optional(),
  selectedCatalogId: z.string().trim().optional(),
  selectedCatalogName: z.string().trim().optional(),
})

export const googleMerchantPutBodySchema = z.object({
  syncStatus: z.enum(['active', 'inactive']),
  selectedMerchantId: z.string().trim().optional(),
  selectedMerchantName: z.string().trim().optional(),
  selectedAggregatorId: z.string().trim().optional(),
})

export const customScriptsBodySchema = z.object({
  headScript: z.string().optional(),
  bodyScript: z.string().optional(),
})

export const MAX_SCRIPT_LENGTH = 200_000

export const SITE_INTEGRATIONS_COLLECTION = 'site-integrations'
export const CUSTOM_SCRIPTS_COLLECTION = 'site-custom-scripts'
export const CONNECTED_META_ACCOUNTS = 'connected-meta-accounts'
export const CONNECTED_GOOGLE_ACCOUNTS = 'connected-google-accounts'
export const META_SYNC_LOGS = 'meta-commerce-manager-sync-logs'
export const GMC_SYNC_LOGS = 'google-merchant-center-sync-logs'

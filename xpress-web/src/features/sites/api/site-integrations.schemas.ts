import { z } from 'zod'
import type { SiteIntegrationKey } from '@/features/sites/lib/site-integrations'

export const SITE_INTEGRATION_API_PATH: Record<SiteIntegrationKey, string> = {
  ga: '/sites/v1/integrations/google-analytics',
  'ms-cr': '/sites/v1/integrations/microsoft-clarity',
  gtm: '/sites/v1/integrations/google-tag-manager',
  meta: '/sites/v1/integrations/meta-pixel',
  'meta-cm': '/sites/v1/integrations/meta-commerce-manager',
  gmc: '/sites/v1/integrations/google-merchant-center',
  gsc: '/sites/v1/integrations/google-search-console',
  tawk: '/sites/v1/integrations/tawk-to',
}

/** Order-updates toggle lives under Trade Settings; not listed with Ads & Marketing. */
export const WHATSAPP_INTEGRATION_API_PATH = '/sites/v1/integrations/whatsapp'

const dateLike = z.union([z.string(), z.date(), z.null()]).optional()

export const idIntegrationSchema = z.object({
  siteId: z.string().optional(),
  provider: z.string().optional(),
  isConnected: z.boolean().optional(),
  measurementId: z.string().optional(),
  hasApiSecret: z.boolean().optional(),
  projectId: z.string().optional(),
  containerId: z.string().optional(),
  environmentId: z.string().optional(),
  pixelId: z.string().optional(),
  hasAccessToken: z.boolean().optional(),
  hasVerificationToken: z.boolean().optional(),
  propertyId: z.string().optional(),
  widgetId: z.string().optional(),
  createdAt: dateLike,
  updatedAt: dateLike,
})

export const whatsappIntegrationSchema = z.object({
  siteId: z.string().optional(),
  provider: z.string().optional(),
  enabled: z.boolean().optional(),
  createdAt: dateLike,
  updatedAt: dateLike,
})

export const metaCommerceIntegrationSchema = z.object({
  siteId: z.string().optional(),
  provider: z.string().optional(),
  isConnected: z.boolean().optional(),
  isMetaAccountConnected: z.boolean().optional(),
  facebookUserId: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  selectedBusinessId: z.string().nullable().optional(),
  selectedBusinessName: z.string().nullable().optional(),
  selectedCatalogId: z.string().nullable().optional(),
  selectedCatalogName: z.string().nullable().optional(),
  syncStatus: z.enum(['active', 'inactive']).optional(),
  syncUpdatedAt: dateLike,
  createdAt: dateLike,
  refreshAt: dateLike,
})

export const googleMerchantIntegrationSchema = z.object({
  siteId: z.string().optional(),
  provider: z.string().optional(),
  isConnected: z.boolean().optional(),
  isGoogleAccountConnected: z.boolean().optional(),
  googleUserId: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  selectedMerchantId: z.string().nullable().optional(),
  selectedMerchantName: z.string().nullable().optional(),
  selectedAggregatorId: z.string().nullable().optional(),
  syncStatus: z.enum(['active', 'inactive']).optional(),
  syncUpdatedAt: dateLike,
  createdAt: dateLike,
  refreshAt: dateLike,
})

export const integrationEnvelopeSchema = z.object({
  integration: z.unknown().nullable(),
})

export const choiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  subtitle: z.string().optional(),
  productCount: z.number().nullable().optional(),
  resourceName: z.string().nullable().optional(),
  aggregatorId: z.string().nullable().optional(),
  websiteUrl: z.string().nullable().optional(),
  isTestAccount: z.boolean().optional(),
})

export const syncLogSchema = z.object({
  id: z.string(),
  method: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
  siteId: z.string().nullable().optional(),
  catalogId: z.string().nullable().optional(),
  catalogueName: z.string().nullable().optional(),
  merchantId: z.string().nullable().optional(),
  merchantName: z.string().nullable().optional(),
  dataSourceName: z.string().nullable().optional(),
  createdAt: dateLike,
  data: z.unknown().nullable().optional(),
})

export const customScriptsSchema = z.object({
  headScript: z.string(),
  bodyScript: z.string(),
  updatedAt: dateLike,
})

export type IdIntegration = z.infer<typeof idIntegrationSchema>
export type WhatsAppIntegration = z.infer<typeof whatsappIntegrationSchema>
export type MetaCommerceIntegration = z.infer<typeof metaCommerceIntegrationSchema>
export type GoogleMerchantIntegration = z.infer<typeof googleMerchantIntegrationSchema>
export type IntegrationChoice = z.infer<typeof choiceSchema>
export type IntegrationSyncLog = z.infer<typeof syncLogSchema>
export type CustomScripts = z.infer<typeof customScriptsSchema>

export type IdIntegrationPutBody =
  | { measurementId: string }
  | { projectId: string }
  | { containerId: string }
  | { pixelId: string }
  | { verificationToken?: string }
  | { propertyId: string; widgetId: string }

export type WhatsAppIntegrationPutBody = {
  enabled: boolean
}

export type MetaCommercePutBody = {
  syncStatus: 'active' | 'inactive'
  selectedBusinessId?: string
  selectedBusinessName?: string
  selectedCatalogId?: string
  selectedCatalogName?: string
}

export type GoogleMerchantPutBody = {
  syncStatus: 'active' | 'inactive'
  selectedMerchantId?: string
  selectedMerchantName?: string
  selectedAggregatorId?: string
}

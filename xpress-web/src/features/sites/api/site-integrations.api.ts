import { client } from '@/lib/http/client'
import type { SiteIntegrationKey } from '@/features/sites/lib/site-integrations'
import {
  choiceSchema,
  customScriptsSchema,
  googleMerchantIntegrationSchema,
  idIntegrationSchema,
  integrationEnvelopeSchema,
  metaCommerceIntegrationSchema,
  SITE_INTEGRATION_API_PATH,
  WHATSAPP_INTEGRATION_API_PATH,
  syncLogSchema,
  type CustomScripts,
  type GoogleMerchantIntegration,
  type GoogleMerchantPutBody,
  type IdIntegration,
  type IdIntegrationPutBody,
  type IntegrationChoice,
  type IntegrationSyncLog,
  type MetaCommerceIntegration,
  type MetaCommercePutBody,
  type WhatsAppIntegration,
  type WhatsAppIntegrationPutBody,
  whatsappIntegrationSchema,
} from './site-integrations.schemas'

export const fetchIdIntegration = async (
  siteId: string,
  key: SiteIntegrationKey,
): Promise<IdIntegration | null> => {
  const { data } = await client.get(SITE_INTEGRATION_API_PATH[key], {
    params: { siteId },
  })
  const envelope = integrationEnvelopeSchema.parse(data)
  if (!envelope.integration) return null
  return idIntegrationSchema.parse(envelope.integration)
}

export const putIdIntegration = async (
  siteId: string,
  key: SiteIntegrationKey,
  body: IdIntegrationPutBody,
): Promise<IdIntegration> => {
  const { data } = await client.put(SITE_INTEGRATION_API_PATH[key], body, {
    params: { siteId },
  })
  const envelope = integrationEnvelopeSchema.parse(data)
  return idIntegrationSchema.parse(envelope.integration)
}

export const deleteIntegration = async (siteId: string, key: SiteIntegrationKey) => {
  await client.delete(SITE_INTEGRATION_API_PATH[key], { params: { siteId } })
}

export const fetchWhatsAppIntegration = async (
  siteId: string,
): Promise<WhatsAppIntegration | null> => {
  const { data } = await client.get(WHATSAPP_INTEGRATION_API_PATH, {
    params: { siteId },
  })
  const envelope = integrationEnvelopeSchema.parse(data)
  if (!envelope.integration) return null
  return whatsappIntegrationSchema.parse(envelope.integration)
}

export const putWhatsAppIntegration = async (
  siteId: string,
  body: WhatsAppIntegrationPutBody,
): Promise<WhatsAppIntegration> => {
  const { data } = await client.put(WHATSAPP_INTEGRATION_API_PATH, body, {
    params: { siteId },
  })
  const envelope = integrationEnvelopeSchema.parse(data)
  return whatsappIntegrationSchema.parse(envelope.integration)
}

export const fetchIntegrationStatuses = async (
  siteId: string,
): Promise<Record<SiteIntegrationKey, boolean>> => {
  const entries = await Promise.all(
    (Object.keys(SITE_INTEGRATION_API_PATH) as SiteIntegrationKey[]).map(async (key) => {
      try {
        const { data } = await client.get(SITE_INTEGRATION_API_PATH[key], {
          params: { siteId },
        })
        const envelope = integrationEnvelopeSchema.parse(data)
        const integration = envelope.integration as { isConnected?: boolean } | null
        return [key, Boolean(integration?.isConnected)] as const
      } catch {
        return [key, false] as const
      }
    }),
  )
  return Object.fromEntries(entries) as Record<SiteIntegrationKey, boolean>
}

export const fetchMetaCommerceIntegration = async (
  siteId: string,
): Promise<MetaCommerceIntegration | null> => {
  const { data } = await client.get(SITE_INTEGRATION_API_PATH['meta-cm'], {
    params: { siteId },
  })
  const envelope = integrationEnvelopeSchema.parse(data)
  if (!envelope.integration) return null
  return metaCommerceIntegrationSchema.parse(envelope.integration)
}

export const putMetaCommerceSync = async (siteId: string, body: MetaCommercePutBody) => {
  const { data } = await client.put(SITE_INTEGRATION_API_PATH['meta-cm'], body, {
    params: { siteId },
  })
  return metaCommerceIntegrationSchema.parse(
    integrationEnvelopeSchema.parse(data).integration,
  )
}

export const fetchMetaBusinesses = async (siteId: string): Promise<IntegrationChoice[]> => {
  const { data } = await client.get(`${SITE_INTEGRATION_API_PATH['meta-cm']}/businesses`, {
    params: { siteId },
  })
  return zArrayChoices(data.businesses)
}

export const fetchMetaCatalogs = async (
  siteId: string,
  businessId: string,
): Promise<IntegrationChoice[]> => {
  const { data } = await client.get(`${SITE_INTEGRATION_API_PATH['meta-cm']}/catalogs`, {
    params: { siteId, businessId },
  })
  return zArrayChoices(data.catalogs).map((item) => ({
    ...item,
    subtitle:
      item.productCount != null ? `${item.productCount} products` : item.subtitle,
  }))
}

export const fetchMetaSyncLogs = async (siteId: string): Promise<IntegrationSyncLog[]> => {
  const { data } = await client.get(`${SITE_INTEGRATION_API_PATH['meta-cm']}/sync-logs`, {
    params: { siteId },
  })
  return (data.logs || []).map((log: unknown) => syncLogSchema.parse(log))
}

export const fetchGoogleMerchantIntegration = async (
  siteId: string,
): Promise<GoogleMerchantIntegration | null> => {
  const { data } = await client.get(SITE_INTEGRATION_API_PATH.gmc, {
    params: { siteId },
  })
  const envelope = integrationEnvelopeSchema.parse(data)
  if (!envelope.integration) return null
  return googleMerchantIntegrationSchema.parse(envelope.integration)
}

export const putGoogleMerchantSync = async (siteId: string, body: GoogleMerchantPutBody) => {
  const { data } = await client.put(SITE_INTEGRATION_API_PATH.gmc, body, {
    params: { siteId },
  })
  return googleMerchantIntegrationSchema.parse(
    integrationEnvelopeSchema.parse(data).integration,
  )
}

export const fetchGoogleMerchants = async (siteId: string): Promise<IntegrationChoice[]> => {
  const { data } = await client.get(`${SITE_INTEGRATION_API_PATH.gmc}/merchants`, {
    params: { siteId },
  })
  return zArrayChoices(data.merchants).map((item) => ({
    ...item,
    subtitle: item.websiteUrl || item.subtitle,
  }))
}

export const fetchGoogleMerchantSyncLogs = async (
  siteId: string,
): Promise<IntegrationSyncLog[]> => {
  const { data } = await client.get(`${SITE_INTEGRATION_API_PATH.gmc}/sync-logs`, {
    params: { siteId },
  })
  return (data.logs || []).map((log: unknown) => syncLogSchema.parse(log))
}

export const fetchCustomScripts = async (siteId: string): Promise<CustomScripts> => {
  const { data } = await client.get('/sites/v1/custom-scripts', { params: { siteId } })
  return customScriptsSchema.parse({
    headScript: data.headScript ?? '',
    bodyScript: data.bodyScript ?? '',
    updatedAt: data.updatedAt,
  })
}

export const putCustomScripts = async (
  siteId: string,
  body: { headScript?: string; bodyScript?: string },
): Promise<CustomScripts> => {
  const { data } = await client.put('/sites/v1/custom-scripts', body, { params: { siteId } })
  return customScriptsSchema.parse({
    headScript: data.headScript ?? '',
    bodyScript: data.bodyScript ?? '',
    updatedAt: data.updatedAt,
  })
}

function zArrayChoices(items: unknown): IntegrationChoice[] {
  if (!Array.isArray(items)) return []
  return items.map((item) => choiceSchema.parse(item))
}

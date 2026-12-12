import { client } from '@/lib/http/client'
import { z } from 'zod'

const shipmentProviderSchema = z.object({
  id: z.string(),
  name: z.string(),
  label: z.string().optional().default(''),
  description: z.string().optional().default(''),
  logoUrl: z.string().optional().default(''),
})

export type ShipmentProvider = z.infer<typeof shipmentProviderSchema> & {
  connected: boolean
}

export const fetchShipmentProviders = async (siteId: string): Promise<ShipmentProvider[]> => {
  const { data } = await client.get('/sites/v1/store/shipment-providers', { params: { siteId } })
  const providers = z.array(shipmentProviderSchema).parse(data.shipmentProviders ?? [])
  return Promise.all(providers.map(async (provider) => {
    const status = await client.get(
      `/sites/v1/store/integrations/shipment/${encodeURIComponent(provider.id)}/status`,
      { params: { siteId } },
    )
    return { ...provider, connected: status.data?.connected === true }
  }))
}

export const fetchShipmentConnectUrl = async (siteId: string, providerId: string): Promise<string> => {
  const { data } = await client.get(
    `/sites/v1/store/integrations/shipment/${encodeURIComponent(providerId)}/connect`,
    { params: { siteId } },
  )
  if (typeof data?.url !== 'string' || !data.url) throw new Error('Connect URL was not returned')
  return data.url
}

export const disconnectShipmentProvider = async (siteId: string, providerId: string) => {
  await client.post(
    `/sites/v1/store/integrations/shipment/${encodeURIComponent(providerId)}/disconnect`,
    {},
    { params: { siteId } },
  )
}

export const fetchShipmentBookUrl = async (siteId: string, providerId: string, orderId: string): Promise<string> => {
  const { data } = await client.post(
    `/sites/v1/store/integrations/shipment/${encodeURIComponent(providerId)}/book`,
    {},
    { params: { siteId, orderId } },
  )
  if (typeof data?.url !== 'string' || !data.url) throw new Error('Booking page was not returned')
  return data.url
}

import { client } from '@/lib/http/client'
import { brandingResponseSchema, type Branding } from './branding.schemas'

export const fetchBranding = async (siteId: string): Promise<Branding> => {
  const { data } = await client.get('/sites/v1/branding', {
    params: { siteId },
  })
  return brandingResponseSchema.parse(data).branding
}

export const updateBranding = async (
  siteId: string,
  branding: Branding,
): Promise<Branding> => {
  const { data } = await client.put(
    '/sites/v1/branding',
    { branding },
    { params: { siteId } },
  )
  return brandingResponseSchema.parse(data).branding
}

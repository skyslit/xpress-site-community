import { client } from '@/lib/http/client'
import { whatsappResponseSchema } from './whatsapp.schemas'

export const fetchWhatsAppNumber = async (siteId: string): Promise<string> => {
  const { data } = await client.get('/sites/v1/store/whatsapp', {
    params: { siteId },
  })
  return whatsappResponseSchema.parse(data).whatsapp
}

export const updateWhatsAppNumber = async (
  siteId: string,
  whatsapp: string,
): Promise<string> => {
  const { data } = await client.put(
    '/sites/v1/store/whatsapp',
    { whatsapp },
    { params: { siteId } },
  )
  return whatsappResponseSchema.parse(data).whatsapp
}

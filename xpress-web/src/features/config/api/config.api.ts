import { client } from '@/lib/http/client'
import { appConfigResponseSchema } from './config.schemas'

export const fetchAppConfig = async () => {
  const { data } = await client.get('/config/v1/app-configs')
  return appConfigResponseSchema.parse(data)
}

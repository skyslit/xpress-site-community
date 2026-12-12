import { client } from '@/lib/http/client'
import {
  apiKeyListResponseSchema,
  createApiKeyResponseSchema,
  type ApiKey,
  type CreateApiKeyPayload,
  type CreatedApiKey,
} from './api-keys.schemas'

export const fetchApiKeys = async (siteId: string): Promise<ApiKey[]> => {
  const { data } = await client.get('/sites/v1/api-keys', { params: { siteId } })
  return apiKeyListResponseSchema.parse(data).apiKeys
}

export const createApiKey = async (
  siteId: string,
  payload: CreateApiKeyPayload,
): Promise<CreatedApiKey> => {
  const { data } = await client.post('/sites/v1/api-keys', payload, {
    params: { siteId },
  })
  return createApiKeyResponseSchema.parse(data)
}

export const revokeApiKey = async (siteId: string, keyId: string): Promise<void> => {
  await client.delete(`/sites/v1/api-keys/${keyId}`, { params: { siteId } })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { createApiKey, fetchApiKeys, revokeApiKey } from '../../api/api-keys.api'
import type { ApiKey, CreateApiKeyPayload } from '../../api/api-keys.schemas'

export const useApiKeys = (siteId: string) =>
  useQuery({
    queryKey: queryKeys.apiKeys.all(siteId),
    queryFn: () => fetchApiKeys(siteId),
    enabled: Boolean(siteId),
  })

export const useCreateApiKey = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateApiKeyPayload) => createApiKey(siteId, payload),
    onSuccess: ({ apiKey }) => {
      queryClient.setQueryData<ApiKey[]>(queryKeys.apiKeys.all(siteId), (current) => [
        apiKey,
        ...(current ?? []),
      ])
    },
  })
}

export const useRevokeApiKey = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (keyId: string) => revokeApiKey(siteId, keyId),
    onSuccess: (_data, keyId) => {
      queryClient.setQueryData<ApiKey[]>(queryKeys.apiKeys.all(siteId), (current) =>
        (current ?? []).filter((key) => key.id !== keyId),
      )
    },
  })
}

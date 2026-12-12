import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { requireUserId } from '@/lib/auth/token-store'
import { queryKeys } from '@/lib/query/keys'
import { refreshAccessToken } from '@/lib/http/refresh'
import {
  createStoreSite,
  deleteSite,
  fetchSites,
  type CreateStorePayload,
  type DeleteSiteBody,
} from '../api/sites.api'

/** Refresh JWT (site claims) then replace the cached membership list. */
const refreshSitesMembership = async (queryClient: QueryClient) => {
  const userId = requireUserId()
  await refreshAccessToken()
  queryClient.setQueryData(queryKeys.sites.all(userId), await fetchSites())
  await queryClient.invalidateQueries({ queryKey: queryKeys.sites.canCreate(userId) })
}

export const useCreateStoreSite = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateStorePayload) => createStoreSite(input),
    onSuccess: () => refreshSitesMembership(queryClient),
  })
}

export const useDeleteSite = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      siteId,
      ...body
    }: DeleteSiteBody & { siteId: string }) => deleteSite(siteId, body),
    onSuccess: () => refreshSitesMembership(queryClient),
  })
}

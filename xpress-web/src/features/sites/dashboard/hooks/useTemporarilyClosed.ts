import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '@/lib/auth/token-store'
import { queryKeys } from '@/lib/query/keys'
import type { Site } from '@/features/sites/api/sites.api'
import {
  fetchTemporarilyClosedStatus,
  updateTemporarilyClosedStatus,
} from '@/features/sites/api/temporarily-closed.api'
import type { UpdateTemporarilyClosedBody } from '@/features/sites/api/temporarily-closed.schemas'

export const useTemporarilyClosed = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.temporarilyClosed.all(siteId ?? ''),
    queryFn: () => fetchTemporarilyClosedStatus(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateTemporarilyClosed = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: UpdateTemporarilyClosedBody) =>
      updateTemporarilyClosedStatus(siteId, body),
    onSuccess: (status) => {
      queryClient.setQueryData(queryKeys.temporarilyClosed.all(siteId), status)

      const sitesKey = queryKeys.sites.all(requireUserId())
      queryClient.setQueryData<Site[]>(sitesKey, (prev) =>
        prev?.map((site) =>
          site.siteId === siteId
            ? { ...site, temporarilyClosed: status.temporarilyClosed }
            : site,
        ),
      )
    },
  })
}

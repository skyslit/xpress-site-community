import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchAnnouncements,
  updateAnnouncements,
} from '@/features/sites/api/announcements.api'
import type { Announcements } from '@/features/sites/api/announcements.schemas'

export const useAnnouncements = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.announcements.all(siteId ?? ''),
    queryFn: () => fetchAnnouncements(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateAnnouncements = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (announcements: Announcements) =>
      updateAnnouncements(siteId, announcements),
    onSuccess: (announcements) => {
      queryClient.setQueryData(queryKeys.announcements.all(siteId), announcements)
    },
  })
}

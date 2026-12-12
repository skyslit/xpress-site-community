import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { requireUserId } from '@/lib/auth/token-store'
import { fetchBasicInfo, updateBasicInfo } from '@/features/sites/api/basic-info.api'
import type { BasicInfo } from '@/features/sites/api/basic-info.schemas'
import type { Site } from '@/features/sites/api/sites.api'
import { syncStoreSetupFlag } from '../lib/store-setup'

export const useBasicInfo = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.basicInfo.all(siteId ?? ''),
    queryFn: () => fetchBasicInfo(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateBasicInfo = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (basicInfo: BasicInfo) => updateBasicInfo(siteId, basicInfo),
    onSuccess: (basicInfo) => {
      queryClient.setQueryData(queryKeys.basicInfo.all(siteId), basicInfo)
      queryClient.setQueryData<Site[]>(queryKeys.sites.all(requireUserId()), (prev) =>
        prev?.map((entry) =>
          entry.siteId === siteId ? { ...entry, name: basicInfo.businessName } : entry,
        ),
      )

      if (basicInfo.logo.imageId) {
        syncStoreSetupFlag(queryClient, siteId, 'logo')
      }
    },
  })
}

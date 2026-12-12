import { useMutation, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '@/lib/auth/token-store'
import { queryKeys } from '@/lib/query/keys'
import {
  addCustomDomain,
  deleteCustomDomain,
  updateSiteSlug,
  verifyDomains,
} from '@/features/sites/api/domains.api'

const invalidateSites = (queryClient: ReturnType<typeof useQueryClient>) => {
  void queryClient.invalidateQueries({ queryKey: queryKeys.sites.all(requireUserId()) })
}

export const useAddCustomDomain = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (domain: string) => addCustomDomain(siteId, domain),
    onSuccess: () => invalidateSites(queryClient),
  })
}

export const useDeleteCustomDomain = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (domain: string) => deleteCustomDomain(siteId, domain),
    onSuccess: () => invalidateSites(queryClient),
  })
}

export const useVerifyDomains = (siteId: string) =>
  useMutation({
    mutationFn: () => verifyDomains(siteId),
  })

export const useUpdateSiteSlug = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (slug: string) => updateSiteSlug(siteId, slug),
    onSuccess: () => invalidateSites(queryClient),
  })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { acceptTerms, fetchTermsStatus } from '../api/terms.api'

export const useTermsStatus = () =>
  useQuery({
    queryKey: queryKeys.legalTermsStatus,
    queryFn: fetchTermsStatus,
    staleTime: 60_000,
    // Poll while the backend is unreachable so the blocking dialog clears itself.
    refetchInterval: ({ state: { error } }) =>
      error instanceof ApiError && (error.isNetworkError || error.status >= 500)
        ? 10_000
        : false,
  })

export const useAcceptTerms = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: acceptTerms,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.legalTermsStatus })
    },
  })
}

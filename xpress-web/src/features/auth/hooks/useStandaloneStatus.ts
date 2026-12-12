import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchStandaloneStatus } from '../api/standalone-auth.api'

/**
 * Retries cover a self-hosted container that is still starting: its web server
 * answers before the API does, so the first calls fail with 502s or connection
 * errors. Only a real answer counts (the status, or a 404 meaning "not
 * standalone"); anything else is retried for about two minutes.
 */
const MAX_STATUS_RETRIES = 45
const statusRetryDelay = (attempt: number) => Math.min(500 * 2 ** attempt, 3000)

/**
 * Whether the API runs with STANDALONE_MODE=true (a self-hosted, single-site
 * install). The status is null on regular servers, which answer 404.
 *
 * Kept fresh on every mount because setupRequired flips once the first account
 * is created; standalone mode itself never changes while the app is open.
 */
export const useStandaloneStatus = () =>
  useQuery({
    queryKey: queryKeys.standaloneAuthStatus,
    queryFn: fetchStandaloneStatus,
    staleTime: 0,
    retry: MAX_STATUS_RETRIES,
    retryDelay: statusRetryDelay,
  })

/**
 * For hiding hosted-only UI (billing, domains). Treated as standalone while the
 * answer is loading, so that UI never flashes up on a standalone server. A
 * request that finally fails counts as not standalone, so the hosted product
 * never loses those sections to a network error.
 */
export const useIsStandalone = (): boolean => {
  const status = useStandaloneStatus()
  if (status.isPending) return true
  return Boolean(status.data)
}

import { useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { TIMINGS } from '@/config/constants'
import { hasRefreshToken, subscribeToTokens } from '@/lib/auth/token-store'
import { fetchSession } from '../api/auth.api'
import type { Session } from '../api/auth.types'

const useHasRefreshToken = () =>
  useSyncExternalStore(subscribeToTokens, hasRefreshToken, () => false)

export type SessionState = {
  session: Session | undefined
  /** True only while a real restore attempt is in flight. */
  isRestoring: boolean
  isAuthenticated: boolean
}

/**
 * The single source of session truth. There is no parallel auth store, because
 * two copies of the user object inevitably disagree.
 *
 * The boot sequence needs no special casing: this just calls /whoami, and if the
 * access token is missing or stale the HTTP interceptor refreshes and replays
 * the request underneath.
 */
export const useSession = (): SessionState => {
  const enabled = useHasRefreshToken()

  const query = useQuery({
    queryKey: queryKeys.session,
    queryFn: fetchSession,
    enabled,
    staleTime: TIMINGS.sessionStaleTimeMs,
    // A 401 here means "not signed in", which is an answer worth acting on.
    retry: false,
    // Catches a session revoked on the server while the tab sat in the background.
    refetchOnWindowFocus: true,
  })

  return {
    session: query.data,
    /**
     * A disabled query still reports `pending`, so without the `enabled` check a
     * signed-out visitor would sit on the loading screen forever.
     */
    isRestoring: enabled && query.isPending,
    isAuthenticated: Boolean(query.data),
  }
}

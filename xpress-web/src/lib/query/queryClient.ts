import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/http/errors'
import { TIMINGS } from '@/config/constants'

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: TIMINGS.sessionStaleTimeMs,
        retry: (failureCount, error) => {
          // 401 and 403 are answers, not transient failures. Retrying them just
          // delays the redirect the user is waiting for.
          // Network errors are owned by the axios retry queue — stacking RQ
          // retries would duplicate in-flight work while offline.
          if (
            error instanceof ApiError &&
            (error.isUnauthorized || error.isForbidden || error.isNetworkError)
          ) {
            return false
          }

          return failureCount < 2
        },
      },
      mutations: {
        /**
         * Not a tuning preference. A retried generate-otp-v2 burns two of the
         * server's seven emails per fifteen minutes and can lock a user out of
         * their own login.
         */
        retry: false,
      },
    },
  })

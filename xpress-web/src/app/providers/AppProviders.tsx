import { useEffect, useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import { PATHS } from '@/app/router/paths'
import { createQueryClient } from '@/lib/query/queryClient'
import { setSessionExpiredHandler } from '@/lib/auth/session-events'
import {
  clearNetworkRetryQueue,
  setOfflineListener,
} from '@/lib/http/network-retry-queue'
import { NoInternetBanner } from '@/components/common/NoInternetBanner'
import { Toaster } from '@/components/ui/sonner'
import { RootErrorBoundary } from './RootErrorBoundary'
import { ThemeProvider } from './ThemeProvider'

export const AppProviders = ({ children }: { children: ReactNode }) => {
  // useState, not a module constant, so the client is never shared across
  // React roots and each test or SSR pass would get a clean cache.
  const [queryClient] = useState(createQueryClient)
  const [noInternet, setNoInternet] = useState(false)

  useEffect(() => {
    setOfflineListener(setNoInternet)
    return () => setOfflineListener(null)
  }, [])

  useEffect(() => {
    /**
     * The HTTP layer cannot reach React, so it calls this when a refresh fails.
     * Dropping the cached session flips the guards, which handles the redirect
     * and preserves ?next= so the same user can resume a deep link.
     *
     * Cross-tab sign-out cleanup runs in RouterRoot; RequireAuth redirects
     * without ?next= when the logout intent flag is set.
     */
    setSessionExpiredHandler(() => {
      clearNetworkRetryQueue(new Error('Session expired'))
      queryClient.clear()
      const path = window.location.pathname
      if (
        path !== PATHS.login &&
        path !== PATHS.cropper &&
        path !== PATHS.plans &&
        path !== PATHS.domainCart &&
        path !== PATHS.formBuilder &&
        !path.startsWith('/forms/') &&
        !path.startsWith('/invite/') &&
        !path.startsWith('/preview-target/')
      ) {
        toast.error('Your session expired. Please sign in again.')
      }
    })

    return () => setSessionExpiredHandler(null)
  }, [queryClient])

  return (
    <RootErrorBoundary>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          {children}
          {noInternet ? <NoInternetBanner /> : null}
          <Toaster position="top-right" richColors />
        </QueryClientProvider>
      </ThemeProvider>
    </RootErrorBoundary>
  )
}

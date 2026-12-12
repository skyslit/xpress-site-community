import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { useSession } from '@/features/auth/hooks/useSession'
import { isLoggingOut } from '@/lib/auth/logout-intent'
import { PATHS, REDIRECT_PARAM } from '../paths'

export const RequireAuth = ({ children }: { children: ReactNode }) => {
  const { isRestoring, isAuthenticated } = useSession()
  const location = useLocation()

  if (isRestoring) {
    return <ScreenLoader label="Restoring your session" />
  }

  if (!isAuthenticated) {
    if (isLoggingOut()) {
      return <Navigate to={PATHS.login} replace />
    }

    // Carrying the attempted path means a deep link survives the detour to login.
    const next = `${location.pathname}${location.search}`
    const search = new URLSearchParams({ [REDIRECT_PARAM]: next })

    return <Navigate to={`${PATHS.login}?${search}`} replace />
  }

  return <>{children}</>
}

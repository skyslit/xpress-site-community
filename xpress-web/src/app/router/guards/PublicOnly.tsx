import type { ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { useSession } from '@/features/auth/hooks/useSession'
import { REDIRECT_PARAM } from '../paths'
import { safeRedirect } from '../safe-redirect'

/** Keeps an already-signed-in user from landing back on the login screen. */
export const PublicOnly = ({ children }: { children: ReactNode }) => {
  const { isRestoring, isAuthenticated } = useSession()
  const [searchParams] = useSearchParams()

  if (isRestoring) {
    return <ScreenLoader label="Restoring your session" />
  }

  if (isAuthenticated) {
    return <Navigate to={safeRedirect(searchParams.get(REDIRECT_PARAM))} replace />
  }

  return <>{children}</>
}

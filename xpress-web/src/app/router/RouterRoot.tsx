import { useEffect } from 'react'
import { Outlet, ScrollRestoration } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { onAuthBroadcast } from '@/lib/auth/session-channel'
import { clearTokens } from '@/lib/auth/token-store'
import { stopSessionTimers } from '@/lib/http/refresh'
import { queryKeys } from '@/lib/query/keys'

/** Mirrors sign-out cleanup in other tabs; RequireAuth handles the redirect. */
export const RouterRoot = () => {
  const queryClient = useQueryClient()

  useEffect(() => {
    return onAuthBroadcast((message) => {
      if (message.type === 'signed-out') {
        clearTokens()
        stopSessionTimers()
        queryClient.clear()
        return
      }

      void queryClient.invalidateQueries({ queryKey: queryKeys.session })
    })
  }, [queryClient])

  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  )
}

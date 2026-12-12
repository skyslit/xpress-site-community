import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2Icon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { PATHS } from '@/app/router/paths'
import { queryKeys } from '@/lib/query/keys'
import { fetchSubscriptionState, syncSubscription } from '../api/subscription.api'
import { isCheckoutSuccessVerified } from '../lib/subscription-helpers'

const SYNC_ATTEMPTS = 3
const SYNC_RETRY_MS = 1_000

export const CreateSiteCallbackPage = () => {
  usePageTitle('Processing payment')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()

  const siteId = searchParams.get('siteId')
  const returnTo = searchParams.get('returnTo')
  const returnPath = returnTo?.startsWith('/') ? returnTo : PATHS.root

  useEffect(() => {
    let alive = true

    void (async () => {
      if (!siteId) {
        navigate(returnPath, { replace: true })
        return
      }

      for (let attempt = 1; attempt <= SYNC_ATTEMPTS; attempt += 1) {
        if (!alive) return
        try {
          if (await syncSubscription(siteId)) break
        } catch (error) {
          console.error('Error syncing subscription:', error)
        }
        if (attempt < SYNC_ATTEMPTS) {
          await new Promise((resolve) => setTimeout(resolve, SYNC_RETRY_MS))
        }
      }
      if (!alive) return

      let paid = false
      try {
        paid = isCheckoutSuccessVerified(await fetchSubscriptionState(siteId))
      } catch (error) {
        console.error('Error verifying checkout:', error)
      }
      if (!alive) return

      void queryClient.invalidateQueries({ queryKey: queryKeys.subscription.state(siteId) })

      if (paid) {
        const url = new URL(returnPath, window.location.origin)
        url.searchParams.set('checkoutSuccess', '1')
        navigate(`${url.pathname}${url.search}`, { replace: true })
      } else {
        navigate(returnPath, { replace: true })
      }
    })()

    return () => {
      alive = false
    }
  }, [navigate, queryClient, siteId, returnPath])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-dvh flex-col items-center justify-center bg-setup-canvas px-6 text-center"
    >
      <Loader2Icon className="size-10 animate-spin text-setup-step" aria-hidden="true" />
      <h1 className="mt-6 text-lg font-medium text-foreground">Verifying your payment…</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This may take a moment. You&apos;ll be redirected shortly.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">Please don&apos;t close this window.</p>
    </div>
  )
}

export default CreateSiteCallbackPage

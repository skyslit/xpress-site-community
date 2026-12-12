import { useEffect, useRef } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import type { SetURLSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { requireUserId } from '@/lib/auth/token-store'
import { queryKeys } from '@/lib/query/keys'
import type { Site } from '@/features/sites/api/sites.api'

const PURCHASE_POLL_MS = 3_000
const PURCHASE_POLL_MAX = 12

type UseDomainPurchasePollOptions = {
  siteId: string
  customDomainCount: number
  searchParams: URLSearchParams
  setSearchParams: SetURLSearchParams
  queryClient: QueryClient
  onPurchaseDetected: () => void
}

export const useDomainPurchasePoll = ({
  siteId,
  customDomainCount,
  searchParams,
  setSearchParams,
  queryClient,
  onPurchaseDetected,
}: UseDomainPurchasePollOptions) => {
  const initialCountRef = useRef<number | null>(null)
  const onPurchaseDetectedRef = useRef(onPurchaseDetected)
  onPurchaseDetectedRef.current = onPurchaseDetected

  const isDomainPurchase = searchParams.get('domainPurchase') === '1'

  useEffect(() => {
    if (!isDomainPurchase) {
      initialCountRef.current = null
      return
    }

    const sitesKey = queryKeys.sites.all(requireUserId())

    if (initialCountRef.current === null) {
      const latest = queryClient.getQueryData<Site[]>(sitesKey)
      const current = latest?.find((s) => s.siteId === siteId)
      initialCountRef.current =
        current?.domains?.filter((d) => d.type === 'custom').length ?? customDomainCount
    }

    const initialCount = initialCountRef.current
    let attempts = 0
    let cancelled = false

    const poll = async () => {
      if (cancelled) return
      attempts += 1
      await queryClient.invalidateQueries({ queryKey: sitesKey })
      await queryClient.invalidateQueries({
        queryKey: queryKeys.sites.purchasedDomains(siteId),
      })

      const latest = queryClient.getQueryData<Site[]>(sitesKey)
      const current = latest?.find((s) => s.siteId === siteId)
      const count = current?.domains?.filter((d) => d.type === 'custom').length ?? 0

      if (count > initialCount || attempts >= PURCHASE_POLL_MAX) {
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete('domainPurchase')
        setSearchParams(nextParams, { replace: true })
        initialCountRef.current = null

        if (count > initialCount) {
          toast.success('Domain purchased successfully')
          onPurchaseDetectedRef.current()
        }
        return
      }

      setTimeout(() => void poll(), PURCHASE_POLL_MS)
    }

    void poll()
    return () => {
      cancelled = true
    }
  }, [customDomainCount, isDomainPurchase, queryClient, searchParams, setSearchParams, siteId])
}

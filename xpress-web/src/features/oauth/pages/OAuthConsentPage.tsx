import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ExternalLinkIcon, PackageIcon, ReceiptTextIcon, StoreIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { Logo } from '@/components/common/Logo'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useSession } from '@/features/auth/hooks/useSession'
import { apiErrorMessage } from '@/lib/http/errors'
import { approveConsentRequest, denyConsentRequest, fetchConsentRequest } from '../api/oauth.api'
import type { ConsentSite, OAuthScope } from '../api/oauth.schemas'

const SCOPE_TEXT: Record<OAuthScope, { icon: typeof PackageIcon; title: string; detail: string }> = {
  products: {
    icon: PackageIcon,
    title: 'Products and categories',
    detail: 'See and change products, including their names, descriptions, prices and stock.',
  },
  orders: {
    icon: ReceiptTextIcon,
    title: 'Orders',
    detail:
      "See orders, including customers' names, phone numbers and addresses, and update their status, payment and tracking. Status changes can notify your customers.",
  },
}

const siteLabel = (site: ConsentSite) => site.name || site.domain || 'Untitled store'

/**
 * Where an app sent by the OAuth server (xpress-api-server /api/oauth2/v1/authorize) asks the
 * signed-in merchant for access. The merchant picks stores; approving or declining sends the
 * browser back to the app.
 */
const OAuthConsentPage = () => {
  const [searchParams] = useSearchParams()
  const requestId = searchParams.get('request') ?? ''
  const { session } = useSession()
  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [leaving, setLeaving] = useState(false)

  const query = useQuery({
    queryKey: ['oauth-consent', requestId],
    queryFn: () => fetchConsentRequest(requestId),
    enabled: Boolean(requestId),
    retry: false,
    refetchOnWindowFocus: false,
  })

  const leave = (redirectTo: string) => {
    setLeaving(true)
    window.location.assign(redirectTo)
  }
  const approve = useMutation({
    mutationFn: (siteIds: string[]) => approveConsentRequest(requestId, siteIds),
    onSuccess: leave,
  })
  const deny = useMutation({ mutationFn: () => denyConsentRequest(requestId), onSuccess: leave })

  const appName = query.data?.request.client.name ?? 'An app'
  usePageTitle(`Connect ${appName}`)

  if (!requestId) {
    return (
      <Shell>
        <ErrorState title="Nothing to approve" description="Start connecting from the app you want to use with Xpress." />
      </Shell>
    )
  }
  if (query.isPending) return <ScreenLoader label="Loading the request" />
  if (query.isError || !query.data) {
    return (
      <Shell>
        <ErrorState
          title="Can't continue"
          description={apiErrorMessage(query.error, 'This request could not be loaded. Start again from the app.')}
        />
      </Shell>
    )
  }

  const { request, sites } = query.data
  // One store needs no choice; with several, the merchant picks.
  const selected = chosen ?? new Set(sites.length === 1 ? [sites[0].id] : [])
  const toggle = (siteId: string, on: boolean) => {
    const next = new Set(selected)
    if (on) next.add(siteId)
    else next.delete(siteId)
    setChosen(next)
  }
  const busy = approve.isPending || deny.isPending || leaving
  const failure = approve.error ?? deny.error

  return (
    <Shell>
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {request.client.name} wants to access your Xpress stores
          </h1>
          <p className="text-sm text-muted-foreground">
            Signed in as <span className="font-medium text-foreground">{session?.email}</span>. After you
            decide, you'll go back to <span className="font-medium text-foreground">{request.client.redirectHost}</span>.
            {request.client.uri ? (
              <>
                {' '}
                <a
                  href={request.client.uri}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 underline underline-offset-2"
                >
                  About this app
                  <ExternalLinkIcon className="size-3" aria-hidden="true" />
                </a>
              </>
            ) : null}
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-sm font-medium text-foreground">It will be able to</h2>
          <ul className="space-y-3">
            {request.scopes.map((scope) => {
              const { icon: Icon, title, detail } = SCOPE_TEXT[scope]
              return (
                <li key={scope} className="flex gap-3">
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="text-sm">
                    <p className="font-medium text-foreground">{title}</p>
                    <p className="text-muted-foreground">{detail}</p>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            It can never do more than your own role on a store allows.
          </p>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-foreground">On these stores</h2>
            {sites.length > 1 ? (
              <button
                type="button"
                className="cursor-pointer text-xs font-medium underline underline-offset-2"
                onClick={() => setChosen(new Set(selected.size === sites.length ? [] : sites.map((site) => site.id)))}
              >
                {selected.size === sites.length ? 'Clear all' : 'Select all'}
              </button>
            ) : null}
          </div>
          {sites.length === 0 ? (
            <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground">
              You don't manage products or orders on any store, so there is nothing to connect.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {sites.map((site) => (
                <li key={site.id}>
                  <label className="flex cursor-pointer items-center gap-3 p-3">
                    <Checkbox
                      checked={selected.has(site.id)}
                      onCheckedChange={(value) => toggle(site.id, value === true)}
                      disabled={busy}
                    />
                    <StoreIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 text-sm">
                      <span className="block truncate font-medium text-foreground">{siteLabel(site)}</span>
                      {site.domain && site.name ? (
                        <span className="block truncate text-muted-foreground">{site.domain}</span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>

        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {apiErrorMessage(failure, 'Something went wrong. Try again.')}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="cursor-pointer" disabled={busy} onClick={() => deny.mutate()}>
            Cancel
          </Button>
          <Button
            type="button"
            className="cursor-pointer"
            disabled={busy || selected.size === 0}
            onClick={() => approve.mutate([...selected])}
          >
            {approve.isPending || leaving ? 'Connecting…' : 'Allow access'}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          You can disconnect this app at any time from a store's Settings → API Keys page.
        </p>
      </div>
    </Shell>
  )
}

const Shell = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-dvh items-start justify-center bg-muted/40 px-4 py-10 sm:items-center">
    <div className="w-full max-w-lg space-y-6">
      <Logo className="h-7" />
      <div className="rounded-xl border border-border bg-white p-6 shadow-sm dark:bg-card">{children}</div>
    </div>
  </div>
)

export default OAuthConsentPage

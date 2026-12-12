import { useNavigate } from 'react-router-dom'
import { ChevronRightIcon, GlobeIcon, Loader2Icon, MessageCircleIcon, PlusIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { PATHS, sitePath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { useSession } from '@/features/auth/hooks/useSession'
import { cn } from '@/lib/utils'
import { isSiteOwner } from '../lib/site-capabilities'
import {
  MAX_OWNED_SITES,
  OWNED_SITE_LIMIT_MESSAGE,
  OWNED_SITE_LIMIT_TITLE,
} from '../lib/site-creation-limits'
import { SUPPORT_WHATSAPP_URL } from '../lib/support'
import { useSites } from '../hooks/useSites'

/** Account-level site list outside /:slug so subscription locks do not reappear on Close. */
export const MySitesPage = () => {
  usePageTitle('My Sites')
  const navigate = useNavigate()
  const { session } = useSession()
  const { data: sites = [], isPending, isError, refetch } = useSites()
  const greetingName = session?.firstName?.trim() || null
  const atOwnedLimit =
    sites.filter((site) => isSiteOwner(site.roles)).length >= MAX_OWNED_SITES

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load your sites"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  if (isPending) {
    return (
      <div className="flex justify-center py-24" role="status" aria-live="polite">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Loading</span>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-6 pt-6 sm:pt-10">
      <header className="space-y-3">
        {greetingName ? (
          <p className="font-bricolage text-base font-light text-muted-foreground">
            Hello, {greetingName}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-4">
          <h1 className="min-w-0 font-bricolage text-3xl font-medium tracking-tight text-foreground">
            My Sites
          </h1>
          {sites.length > 0 && !atOwnedLimit ? (
            <Button className="shrink-0" onClick={() => navigate(PATHS.createSetup)}>
              <PlusIcon aria-hidden="true" />
              Create site
            </Button>
          ) : null}
        </div>
        {atOwnedLimit ? (
          <div className="rounded-xl border border-border bg-muted/30 px-4 py-3.5">
            <p className="text-sm font-medium text-foreground">{OWNED_SITE_LIMIT_TITLE}</p>
            <p className="mt-1 text-sm text-muted-foreground">{OWNED_SITE_LIMIT_MESSAGE}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => window.open(SUPPORT_WHATSAPP_URL, '_blank', 'noopener,noreferrer')}
            >
              <MessageCircleIcon className="size-4" aria-hidden="true" />
              Contact us
            </Button>
          </div>
        ) : null}
      </header>

      {sites.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-16 text-center">
          <span className="flex size-20 items-center justify-center rounded-3xl bg-background shadow-sm ring-1 ring-border">
            <GlobeIcon className="size-9 text-muted-foreground" aria-hidden="true" />
          </span>
          <h2 className="mt-5 text-base font-semibold text-foreground">
            Create your first site
          </h2>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Set up a storefront in minutes and manage everything from one place.
          </p>
          <Button className="mt-6" onClick={() => navigate(PATHS.createSetup)}>
            <PlusIcon aria-hidden="true" />
            Create New Site
          </Button>
        </div>
      ) : (
        <ul className="space-y-3 pb-10">
          {sites.map((site) => {
            const slug = site.slug
            const roleLabel = isSiteOwner(site.roles) ? 'Owner' : 'Member'
            return (
              <li key={site.siteId}>
                <button
                  type="button"
                  disabled={!slug}
                  className={cn(
                    'group flex w-full items-center gap-3.5 rounded-xl border border-border bg-background px-4 py-3.5 text-left transition-all',
                    'hover:border-foreground/15 hover:bg-muted/30 hover:shadow-sm',
                    'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                    'disabled:pointer-events-none disabled:opacity-50',
                  )}
                  onClick={() => slug && navigate(sitePath(slug))}
                >
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted">
                    <GlobeIcon className="size-5 text-muted-foreground" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[15px] font-medium text-foreground">
                        {site.name}
                      </span>
                      <span className="shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {roleLabel}
                      </span>
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {slug ? `/${slug}` : 'Not ready yet'}
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                    aria-hidden="true"
                  />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default MySitesPage

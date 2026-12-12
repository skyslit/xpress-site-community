import { useNavigate } from 'react-router-dom'
import {
  CheckIcon,
  ChevronsUpDownIcon,
  LayoutGridIcon,
  MessageCircleIcon,
  PlusIcon,
  StoreIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { PATHS, sitePath } from '@/app/router/paths'
import { cn } from '@/lib/utils'
import type { Site } from '../../api/sites.api'
import { isSiteOwner } from '../../lib/site-capabilities'
import {
  MAX_OWNED_SITES,
  OWNED_SITE_LIMIT_MESSAGE,
} from '../../lib/site-creation-limits'
import { SUPPORT_WHATSAPP_URL } from '../../lib/support'
import { useSites } from '../../hooks/useSites'
import { useIsStandalone } from '@/features/auth/hooks/useStandaloneStatus'

type SiteSwitcherMenuProps = {
  activeSite: Site
  collapsed?: boolean
  onNavigate?: () => void
}

export const SiteSwitcherMenu = ({ activeSite, collapsed = false, onNavigate }: SiteSwitcherMenuProps) => {
  const navigate = useNavigate()
  const { data: sites = [] } = useSites()
  // Self-hosted installs serve a single site: no site list page, no new sites.
  const isStandalone = useIsStandalone()
  const atOwnedLimit =
    sites.filter((site) => isSiteOwner(site.roles)).length >= MAX_OWNED_SITES

  const goTo = (path: string) => {
    onNavigate?.()
    navigate(path)
  }

  const trigger = (
    <DropdownMenuTrigger asChild>
      <Button
        variant="outline"
        size={collapsed ? 'icon' : 'default'}
        aria-label={`Current site: ${activeSite.name}. Switch site`}
        className={cn(
          'border-border bg-muted/50 font-medium shadow-none',
          !collapsed && 'h-auto w-full justify-start gap-2 px-3 py-2 text-left',
        )}
      >
        <StoreIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm text-foreground">{activeSite.name}</span>
            <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </>
        )}
      </Button>
    </DropdownMenuTrigger>
  )

  return (
    <DropdownMenu>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right">{activeSite.name}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}

      <DropdownMenuContent align="start" side={collapsed ? 'right' : 'bottom'} className="w-64">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Your sites
        </DropdownMenuLabel>
        <div className="max-h-72 overflow-y-auto">
          {sites.map((site) => {
            const isActive = site.siteId === activeSite.siteId
            const slug = site.slug
            return (
              <DropdownMenuItem
                key={site.siteId}
                disabled={!slug}
                onSelect={() => {
                  if (slug && !isActive) goTo(sitePath(slug))
                }}
              >
                <StoreIcon aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground">{site.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {slug ?? 'Not ready yet'}
                  </p>
                </div>
                {isActive && <CheckIcon className="text-foreground" aria-label="Current site" />}
              </DropdownMenuItem>
            )
          })}
        </div>
        {isStandalone ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => goTo(PATHS.sites)}>
              <LayoutGridIcon aria-hidden="true" />
              Manage all sites
            </DropdownMenuItem>
            {atOwnedLimit ? (
              <>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5">
                  <p className="text-xs text-muted-foreground">{OWNED_SITE_LIMIT_MESSAGE}</p>
                </div>
                <DropdownMenuItem
                  onSelect={() => {
                    onNavigate?.()
                    window.open(SUPPORT_WHATSAPP_URL, '_blank', 'noopener,noreferrer')
                  }}
                >
                  <MessageCircleIcon aria-hidden="true" />
                  Contact us
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem onSelect={() => goTo(PATHS.createSetup)}>
                <PlusIcon aria-hidden="true" />
                Create new site
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

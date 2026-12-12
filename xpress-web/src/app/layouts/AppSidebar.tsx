import type { ComponentType } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ChevronDownIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'
import { Logo } from '@/components/common/Logo'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { PATHS, siteDashboardPath } from '@/app/router/paths'
import { cn } from '@/lib/utils'
import type { Site } from '@/features/sites/api/sites.api'
import { useIsStandalone } from '@/features/auth/hooks/useStandaloneStatus'
import { STORE_NAV_ITEMS, type NavChildItem, type NavItem } from '@/features/sites/dashboard/config/nav-config'
import { canAccessSitePath } from '@/features/sites/lib/site-route-access'
import { SiteSwitcherMenu } from '@/features/sites/dashboard/components/SiteSwitcherMenu'
import { useSidebar } from './SidebarContext'

type AppSidebarProps = {
  site?: Site
  collapsed?: boolean
  onNavigate?: () => void
}

const pathIsUnder = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`)

const isStoreSectionActive = (pathname: string, slug: string, links: NavChildItem[]) =>
  links.some((entry) => pathIsUnder(pathname, siteDashboardPath(slug, entry.id)))

const NavLinkItem = ({
  to,
  end,
  icon: Icon,
  label,
  collapsed,
  onNavigate,
  isActiveOverride,
}: {
  to: string
  end?: boolean
  icon: ComponentType<{ className?: string; active?: boolean }>
  label: string
  collapsed?: boolean
  onNavigate?: () => void
  isActiveOverride?: boolean
}) => {
  const link = (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) => {
        const active = isActiveOverride ?? isActive
        return cn(
          'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          collapsed && 'justify-center px-2',
          active
            ? 'bg-[#F2F2F7] text-black dark:bg-muted dark:text-foreground'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )
      }}
    >
      {({ isActive }) => {
        const active = isActiveOverride ?? isActive
        return (
          <>
            {active && (
              <span className="absolute top-1/2 left-0 h-5 w-0.5 -translate-y-1/2 rounded-full bg-black dark:bg-foreground" />
            )}
            <Icon className="size-4 shrink-0" active={active} aria-hidden="true" />
            {!collapsed && <span className="truncate">{label}</span>}
          </>
        )
      }}
    </NavLink>
  )

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    )
  }

  return link
}

const SubNavLink = ({
  to,
  label,
  onNavigate,
}: {
  to: string
  label: string
  onNavigate?: () => void
}) => (
  <NavLink
    to={to}
    onClick={onNavigate}
    className={({ isActive }) =>
      cn(
        'block truncate rounded-md px-2.5 py-1.5 text-[13px] leading-snug transition-colors',
        isActive
          ? 'bg-[#F2F2F7] font-medium text-black dark:bg-muted dark:text-foreground'
          : 'font-normal text-muted-foreground hover:bg-muted hover:text-foreground',
      )
    }
  >
    {label}
  </NavLink>
)

const StoreNavGroup = ({
  item,
  links,
  slug,
  pathname,
  onNavigate,
}: {
  item: NavItem
  links: NavChildItem[]
  slug: string
  pathname: string
  onNavigate?: () => void
}) => {
  const Icon = item.icon
  const to = siteDashboardPath(slug, item.id)
  const sectionActive = isStoreSectionActive(pathname, slug, links)

  return (
    <div className="flex flex-col" role="group" aria-label={item.label}>
      <Link
        to={to}
        onClick={onNavigate}
        aria-expanded={sectionActive}
        className={cn(
          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-foreground',
          sectionActive ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        <Icon
          className={cn('size-4 shrink-0', sectionActive && 'text-black dark:text-foreground')}
          active={sectionActive}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <ChevronDownIcon
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            sectionActive && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </Link>
      {sectionActive ? (
        <div className="ml-5.5 mt-0.5 flex flex-col gap-0.5 border-l border-border py-0.5 pl-2.5">
          {links.map((child) => (
            <SubNavLink
              key={child.segment}
              to={siteDashboardPath(slug, child.id)}
              label={child.label}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export const AppSidebar = ({ site, collapsed = false, onNavigate }: AppSidebarProps) => {
  const isStandalone = useIsStandalone()
  const { toggleCollapsed } = useSidebar()
  const { pathname } = useLocation()
  const siteSlug = site?.slug

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        className={cn(
          'flex h-full flex-col border-r border-border bg-surface transition-[width] duration-200',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <div className={cn('flex h-14 items-center border-b border-border', collapsed ? 'justify-center px-2' : 'px-4')}>
          <Link to={PATHS.root} onClick={onNavigate} className="flex items-center">
            <Logo markOnly={collapsed} className={collapsed ? 'size-7' : 'h-7 w-auto'} />
          </Link>
        </div>

        {site && (
          <div className={cn('border-b border-border py-3', collapsed ? 'flex justify-center px-2' : 'px-4')}>
            <SiteSwitcherMenu activeSite={site} collapsed={collapsed} onNavigate={onNavigate} />
          </div>
        )}

        <ScrollArea className="flex-1">
          {siteSlug ? (
            <nav aria-label="Main navigation" className="flex flex-col gap-1 p-3">
              {!collapsed && (
                <p className="mb-1 px-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Store
                </p>
              )}
              {STORE_NAV_ITEMS.filter(
                (item) =>
                  canAccessSitePath(site?.roles, item.segment ?? '') &&
                  // Self-hosted installs have no social (Instagram) integration.
                  !(isStandalone && item.id === 'social'),
              ).map((item) =>
                item.children && !collapsed ? (
                  <StoreNavGroup
                    key={item.id}
                    item={item}
                    links={item.children.filter((child) =>
                      canAccessSitePath(site?.roles, child.segment),
                    )}
                    slug={siteSlug}
                    pathname={pathname}
                    onNavigate={onNavigate}
                  />
                ) : (
                  <NavLinkItem
                    key={item.id}
                    to={siteDashboardPath(siteSlug, item.id)}
                    end={item.id === 'dashboard'}
                    icon={item.icon}
                    label={item.label}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                    isActiveOverride={
                      collapsed && item.children
                        ? isStoreSectionActive(
                            pathname,
                            siteSlug,
                            item.children.filter((child) =>
                              canAccessSitePath(site?.roles, child.segment),
                            ),
                          )
                        : undefined
                    }
                  />
                ),
              )}
            </nav>
          ) : null}
        </ScrollArea>

        <div className="hidden border-t border-border p-3 lg:block">
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'default'}
            className={cn('w-full', !collapsed && 'justify-start gap-2')}
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpenIcon className="size-4" />
            ) : (
              <>
                <PanelLeftCloseIcon className="size-4" />
                Collapse
              </>
            )}
          </Button>
        </div>
      </aside>
    </TooltipProvider>
  )
}

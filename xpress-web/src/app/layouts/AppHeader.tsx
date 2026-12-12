import { toast } from 'sonner'
import { LogOutIcon, MenuIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
// #TODO: re-enable theme toggle
// import { ThemeToggle } from '@/components/common/ThemeToggle'
import { PATHS } from '@/app/router/paths'
import { useSession } from '@/features/auth/hooks/useSession'
import { useLogout } from '@/features/auth/hooks/useAuthMutations'
import { displayName, initials } from '@/features/auth/api/auth.types'
import { NotificationsBell } from '@/features/notifications/components/NotificationsBell'
import type { Site } from '@/features/sites/api/sites.api'
import { SiteStatusMenu } from '@/features/sites/dashboard/components/SiteStatusMenu'
import { useSidebar } from './SidebarContext'

type AppHeaderProps = {
  site?: Site
}

export const AppHeader = ({ site }: AppHeaderProps) => {
  const { session } = useSession()
  const logout = useLogout()
  const { setMobileOpen } = useSidebar()

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        toast.success('Signed out')
      },
    })
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
        >
          <MenuIcon aria-hidden="true" />
        </Button>

        {site ? (
          <div className="min-w-0">
            <SiteStatusMenu activeSite={site} />
          </div>
        ) : (
          <Link to={PATHS.root} className="text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden">
            Xpress
          </Link>
        )}
      </div>

      <div className="flex items-center gap-1">
        {/* #TODO: re-enable theme toggle */}
        {/* <ThemeToggle /> */}
        {site ? (
          <NotificationsBell site={site} />
        ) : null}

        {session && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Account menu">
                <Avatar className="size-8">
                  <AvatarFallback className="text-xs">{initials(session)}</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="truncate font-normal">
                {displayName(session)}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleLogout} disabled={logout.isPending}>
                <LogOutIcon aria-hidden="true" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  )
}

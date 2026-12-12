import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import type { Site } from '@/features/sites/api/sites.api'
import { SubscriptionBanner } from '@/features/sites/dashboard/components/SubscriptionBanner'
import { AppHeader } from './AppHeader'
import { AppSidebar } from './AppSidebar'
import { useSidebar } from './SidebarContext'

type AppShellProps = {
  site?: Site
  children: ReactNode
}

/** Shared authenticated chrome. Pass `site` on site routes; omit on workspace routes. */
export const AppShell = ({ site, children }: AppShellProps) => {
  const { collapsed, mobileOpen, setMobileOpen } = useSidebar()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    mainRef.current?.scrollTo(0, 0)
  }, [pathname])

  useLayoutEffect(() => {
    const html = document.documentElement
    html.style.overflow = 'hidden'
    return () => {
      html.style.overflow = ''
    }
  }, [])

  return (
    <div className="flex h-svh overflow-hidden bg-white dark:bg-background">
      <div className="hidden shrink-0 md:block">
        <AppSidebar site={site} collapsed={collapsed} />
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 p-0" showCloseButton={false}>
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>
          <AppSidebar site={site} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white dark:bg-background">
        <AppHeader site={site} />
        {site ? <SubscriptionBanner site={site} /> : null}
        <main
          ref={mainRef}
          className="min-h-0 flex-1 overflow-auto bg-page-canvas dark:bg-background"
        >
          <div className="flex min-h-full w-full flex-col px-6 pt-6 pb-16">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

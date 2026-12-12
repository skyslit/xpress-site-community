import { Outlet } from 'react-router-dom'
import { SidebarProvider } from './SidebarContext'

/** Auth-gated shell provider. Route layouts own chrome via AppShell. */
export const AuthenticatedLayout = () => (
  <SidebarProvider>
    <Outlet />
  </SidebarProvider>
)

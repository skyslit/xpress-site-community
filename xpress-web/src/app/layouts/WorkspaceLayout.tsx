import { Outlet } from 'react-router-dom'
import { AppShell } from './AppShell'

/** Pre-site routes (root redirect, create) — no active site chrome. */
export const WorkspaceLayout = () => (
  <AppShell>
    <Outlet />
  </AppShell>
)

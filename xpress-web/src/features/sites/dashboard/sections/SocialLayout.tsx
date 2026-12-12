import { Outlet, useOutletContext } from 'react-router-dom'
import type { SiteDashboardContext } from '../hooks/useSiteDashboardContext'

/** Forwards SitePage outlet context so nested Social screens can use useSiteDashboardContext. */
const SocialLayout = () => {
  const context = useOutletContext<SiteDashboardContext>()
  return <Outlet context={context} />
}

export default SocialLayout

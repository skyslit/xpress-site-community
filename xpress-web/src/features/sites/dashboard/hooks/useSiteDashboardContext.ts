import { useOutletContext } from 'react-router-dom'
import type { Site } from '@/features/sites/api/sites.api'
import type { SiteCountry } from '@/features/sites/data/countries'

export type SiteDashboardContext = {
  site: Site
  siteCountry: SiteCountry
  currencySymbol: string
  countryCode: string
  country: string
}

export const useSiteDashboardContext = () =>
  useOutletContext<SiteDashboardContext>()

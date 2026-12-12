import { PlusIcon } from 'lucide-react'
import {
  INTEGRATION_META,
  SITE_INTEGRATION_KEYS,
} from '@/features/sites/lib/site-integrations'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useIntegrationStatuses } from '../../hooks/useSiteIntegrations'
import { SettingsCard } from './SettingsCard'
import { SettingsIntegrationRow } from './SettingsIntegrationRow'

export const BROWSE_INTEGRATIONS_ITEM_ID = 'browse-integrations'

type SettingsAdsMarketingSectionProps = {
  onItemClick: (id: string) => void
}

export const SettingsAdsMarketingSection = ({ onItemClick }: SettingsAdsMarketingSectionProps) => {
  const { site } = useSiteDashboardContext()
  const { data: statuses } = useIntegrationStatuses(site.siteId)

  return (
    <SettingsCard title="Ads & Marketing">
      {SITE_INTEGRATION_KEYS.map((key) => {
        const item = INTEGRATION_META[key]
        return (
          <SettingsIntegrationRow
            key={key}
            icon={item.icon}
            label={item.title}
            isConnected={Boolean(statuses?.[key])}
            onClick={() => onItemClick(key)}
          />
        )
      })}
      <button
        type="button"
        onClick={() => onItemClick(BROWSE_INTEGRATIONS_ITEM_ID)}
        className="flex w-full items-center gap-2 px-3 py-3.5 text-sm font-medium text-action-link transition-colors hover:bg-muted/50 active:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <PlusIcon className="size-4" aria-hidden="true" />
        Browse More Integrations
      </button>
    </SettingsCard>
  )
}

import { GlobeIcon } from 'lucide-react'
import { SettingsCard } from './SettingsCard'
import { LucideSettingsIcon } from './SettingsNavIcon'
import { SettingsNavRow } from './SettingsNavRow'

type SettingsDomainsSectionProps = {
  storeUrl: string | null
  onItemClick: (id: string) => void
}

export const SettingsDomainsSection = ({
  storeUrl,
  onItemClick,
}: SettingsDomainsSectionProps) => (
  <SettingsCard title="Domains">
    {storeUrl ? (
      <div className="flex w-full items-center gap-3 px-3 py-3.5">
        <span className="inline-block size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-sm text-foreground">{storeUrl}</span>
      </div>
    ) : (
      <div className="px-3 py-3.5 text-sm text-muted-foreground">No domain configured yet</div>
    )}
    <SettingsNavRow
      icon={<LucideSettingsIcon icon={GlobeIcon} />}
      label="Manage Domains"
      description="Manage your site domains"
      onClick={() => onItemClick('domain-url')}
    />
  </SettingsCard>
)

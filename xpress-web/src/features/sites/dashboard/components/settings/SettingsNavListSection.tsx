import type { SettingsNavItem } from '../../lib/settings.config'
import { SettingsCard } from './SettingsCard'
import { settingsNavIcon } from './SettingsNavIcon'
import { SettingsNavRow } from './SettingsNavRow'

type SettingsNavListSectionProps = {
  title: string
  items: SettingsNavItem[]
  onItemClick: (id: string) => void
}

export const SettingsNavListSection = ({
  title,
  items,
  onItemClick,
}: SettingsNavListSectionProps) => (
  <SettingsCard title={title}>
    {items.map((item) => (
      <SettingsNavRow
        key={item.id}
        icon={settingsNavIcon(item.icon, { destructive: item.destructive })}
        label={item.label}
        description={item.description}
        destructive={item.destructive}
        onClick={() => onItemClick(item.id)}
      />
    ))}
  </SettingsCard>
)

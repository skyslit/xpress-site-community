import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { DeliveryTab } from '../../../lib/shipping-delivery'

type DeliveryOptionTabsProps = {
  value: DeliveryTab
  onChange: (value: DeliveryTab) => void
}

const tabTriggerClass =
  'min-w-0 flex-1 rounded-lg px-3 font-medium text-foreground hover:text-foreground data-active:bg-background data-active:font-semibold data-active:text-foreground data-active:shadow-sm md:min-w-44 md:flex-none md:px-8 dark:text-foreground dark:hover:text-foreground'

export const DeliveryOptionTabs = ({ value, onChange }: DeliveryOptionTabsProps) => (
  <Tabs
    value={value}
    onValueChange={(next) => {
      if (next === 'domestic' || next === 'international') onChange(next)
    }}
    className="w-full gap-0 md:w-fit"
  >
    <TabsList
      className="h-10 w-full rounded-xl border border-border bg-muted p-1 sm:h-11 md:w-fit"
      aria-label="Delivery region"
    >
      <TabsTrigger value="domestic" className={tabTriggerClass}>
        Domestic
      </TabsTrigger>
      <TabsTrigger value="international" className={tabTriggerClass}>
        International
      </TabsTrigger>
    </TabsList>
  </Tabs>
)

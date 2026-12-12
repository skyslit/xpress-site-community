import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  TUTORIAL_SECTION_FILTERS,
  type TutorialSectionFilter,
} from '../../../lib/tutorial-videos'

type TutorialSectionTabsProps = {
  value: TutorialSectionFilter
  onChange: (value: TutorialSectionFilter) => void
}

export const TutorialSectionTabs = ({
  value,
  onChange,
}: TutorialSectionTabsProps) => (
  <Tabs
    value={value}
    onValueChange={(next) => onChange(next as TutorialSectionFilter)}
    className="w-full gap-0"
  >
    <TabsList
      variant="line"
      aria-label="Tutorial video filters"
      className="h-auto w-full justify-start gap-5 rounded-none border-b border-border bg-transparent p-0"
    >
      {TUTORIAL_SECTION_FILTERS.map((tab) => (
        <TabsTrigger
          key={tab.key}
          value={tab.key}
          className="flex-none rounded-none border-0 px-0.5 pb-2.5 pt-1 text-sm after:bottom-0! data-active:bg-transparent data-active:shadow-none"
        >
          {tab.label}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
)

import { PencilIcon, PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DeliveryOptionTabs } from './DeliveryOptionTabs'
import {
  DomesticDeliveryOptionCard,
  InternationalDeliveryOptionCard,
} from './DeliveryOptionCard'
import type { DeliveryOption, InternationalOption } from '@/features/sites/api/delivery-settings.schemas'
import type { DeliveryTab } from '../../../lib/shipping-delivery'

type DeliveryOptionsSectionProps = {
  tab: DeliveryTab
  onTabChange: (tab: DeliveryTab) => void
  options: DeliveryOption[]
  internationalOption: InternationalOption | null
  isIndia: boolean
  onAddDomestic: () => void
  onEditDomestic: (optionId: string) => void
  onEditInternational: () => void
}

const addButtonClass =
  'shrink-0 gap-1.5 bg-black font-semibold text-white hover:bg-black/90 hover:text-white'

const AddOptionLabel = () => (
  <>
    <span className="md:hidden">Add</span>
    <span className="hidden md:inline">Add Option</span>
  </>
)

export const DeliveryOptionsSection = ({
  tab,
  onTabChange,
  options,
  internationalOption,
  isIndia,
  onAddDomestic,
  onEditDomestic,
  onEditInternational,
}: DeliveryOptionsSectionProps) => {
  const domesticOptions = options.filter(
    (option): option is DeliveryOption & { id: string } => Boolean(option.id),
  )
  const internationalCount = internationalOption ? 1 : 0

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">Delivery Options</h2>
      <DeliveryOptionTabs value={tab} onChange={onTabChange} />

      {tab === 'domestic' ? (
        <>
          <div className="mt-5 flex items-center justify-between gap-3">
            <h3 className="text-sm font-medium text-foreground">
              Domestic Delivery Options ({domesticOptions.length})
            </h3>
            <Button type="button" size="sm" onClick={onAddDomestic} className={addButtonClass}>
              <PlusIcon className="size-4" aria-hidden="true" />
              <AddOptionLabel />
            </Button>
          </div>
          {domesticOptions.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {domesticOptions.map((option) => (
                <DomesticDeliveryOptionCard
                  key={option.id}
                  option={option}
                  isIndia={isIndia}
                  onClick={() => onEditDomestic(option.id)}
                />
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className="mt-5 flex items-center justify-between gap-3">
            <h3 className="text-sm font-medium text-foreground">
              International Delivery Options ({internationalCount})
            </h3>
            <Button
              type="button"
              size="sm"
              onClick={onEditInternational}
              className={addButtonClass}
            >
              {internationalOption ? (
                <>
                  <PencilIcon className="size-4" aria-hidden="true" />
                  Edit
                </>
              ) : (
                <>
                  <PlusIcon className="size-4" aria-hidden="true" />
                  <AddOptionLabel />
                </>
              )}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <InternationalDeliveryOptionCard
              option={internationalOption}
              onClick={onEditInternational}
            />
          </div>
        </>
      )}
    </section>
  )
}

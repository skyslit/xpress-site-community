import { ChevronRightIcon, GlobeIcon, TruckIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { DeliveryOption, InternationalOption } from '@/features/sites/api/delivery-settings.schemas'
import {
  formatExpectedDeliveryDaysPreview,
  formatInr,
  rateRangeLabel,
} from '../../../lib/shipping-delivery'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type DomesticDeliveryOptionCardProps = {
  option: DeliveryOption
  isIndia: boolean
  onClick: () => void
}

const optionCardClass =
  'flex h-full w-full cursor-pointer flex-col gap-3 rounded-xl border border-border bg-card px-4 py-4 text-left shadow-sm transition-[border-color,box-shadow] hover:border-foreground/25 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export const DomesticDeliveryOptionCard = ({
  option,
  isIndia,
  onClick,
}: DomesticDeliveryOptionCardProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const isActive = option.enabled !== false

  return (
    <button type="button" onClick={onClick} className={optionCardClass}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-action/10 text-action">
          <TruckIcon className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-sm font-medium text-foreground">
              {option.title || 'Untitled option'}
            </p>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </div>
          {option.description ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{option.description}</p>
          ) : null}
        </div>
      </div>

      <StatusRow isActive={isActive} isDefault={Boolean(option.isDefault)} />

      {option.conditionalRates.length > 0 && (
        <RateTable
          headers={
            isIndia
              ? ['Vol.', 'Within district', 'Within state', 'Out of state']
              : ['Vol.', 'Shipping fee']
          }
          rows={option.conditionalRates.map((rate) =>
            isIndia
              ? [
                  rateRangeLabel(rate),
                  formatInr(rate.withinDistrict, currencySymbol),
                  formatInr(rate.withinState, currencySymbol),
                  formatInr(rate.outOfState, currencySymbol),
                ]
              : [
                  rateRangeLabel(rate),
                  formatInr(rate.withinDistrict, currencySymbol),
                ],
          )}
        />
      )}
    </button>
  )
}

type InternationalDeliveryOptionCardProps = {
  option: InternationalOption | null
  onClick: () => void
}

export const InternationalDeliveryOptionCard = ({
  option,
  onClick,
}: InternationalDeliveryOptionCardProps) => {
  const { currencySymbol, country } = useSiteDashboardContext()
  const storeCountryName = (country || '').trim() || 'India'
  const isActive = option != null && !option.disableInternationalDelivery
  const statusLabel = option == null
    ? 'Not configured'
    : option.disableInternationalDelivery
      ? 'Disabled'
      : 'Active'

  return (
    <button type="button" onClick={onClick} className={optionCardClass}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-action/10 text-action">
          <GlobeIcon className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-sm font-medium text-foreground">International Shipping</p>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            Delivery to countries outside {storeCountryName}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2">
        <span
          className={cn('size-1.5 rounded-full', isActive ? 'bg-success' : 'bg-muted-foreground')}
          aria-hidden="true"
        />
        <span className="text-xs font-medium text-foreground">{statusLabel}</span>
      </div>

      <RateTable
        headers={['Fee', 'Expected delivery']}
        rows={[
          [
            option ? formatInr(option.internationalFee, currencySymbol) : 'Not set',
            option?.hideExpectedDeliveryEta
              ? 'Hidden'
              : option?.expectedDeliveryDays != null
                ? formatExpectedDeliveryDaysPreview(option.expectedDeliveryDays)
                : 'Not set',
          ],
          ...(option?.offerFreeDelivery
            ? [['Free above', formatInr(option.minOrderValue ?? 0, currencySymbol)]]
            : []),
        ]}
      />
    </button>
  )
}

const StatusRow = ({ isActive, isDefault }: { isActive: boolean; isDefault: boolean }) => (
  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
      <span
        className={cn('size-1.5 rounded-full', isActive ? 'bg-success' : 'bg-muted-foreground')}
        aria-hidden="true"
      />
      {isActive ? 'Active' : 'Disabled'}
    </span>
    {isDefault ? (
      <Badge className="h-5 rounded-md px-2 font-medium">Primary</Badge>
    ) : null}
  </div>
)

type RateTableProps = {
  headers: string[]
  rows: string[][]
}

const RateTable = ({ headers, rows }: RateTableProps) => (
  <div className="overflow-hidden rounded-lg border border-border">
    <table className="w-full text-xs">
      <thead className="bg-muted/60">
        <tr>
          {headers.map((header, index) => (
            <th
              key={header}
              className={cn(
                'px-2.5 py-2 font-medium text-muted-foreground',
                index === 0 ? 'text-left' : 'text-right',
              )}
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex} className="border-t border-border">
            {row.map((cell, cellIndex) => (
              <td
                key={`${rowIndex}-${cellIndex}`}
                className={cn(
                  'px-2.5 py-2 font-medium text-foreground',
                  cellIndex === 0 ? 'text-left' : 'text-right',
                )}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

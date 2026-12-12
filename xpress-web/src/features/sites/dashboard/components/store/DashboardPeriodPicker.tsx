import { useState } from 'react'
import { format } from 'date-fns'
import { CalendarIcon } from 'lucide-react'
import type { DateRange } from 'react-day-picker'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { SalesPeriod } from '../../lib/store-dashboard.types'
import { SALES_PERIOD_LABELS } from '../../lib/store-dashboard.utils'

const periodTriggerClass =
  'h-8 rounded-full border-border bg-card px-3.5 font-plex text-xs font-normal shadow-none hover:bg-muted data-[size=sm]:h-8 data-[size=sm]:rounded-full'

type DashboardPeriodPickerProps = {
  period: SalesPeriod
  customRange: { start: Date; end: Date } | null
  onPeriodChange: (period: SalesPeriod) => void
  onCustomRangeChange: (range: { start: Date; end: Date }) => void
  ariaLabel: string
}

export const DashboardPeriodPicker = ({
  period,
  customRange,
  onPeriodChange,
  onCustomRangeChange,
  ariaLabel,
}: DashboardPeriodPickerProps) => {
  const [rangeOpen, setRangeOpen] = useState(false)
  const [draftRange, setDraftRange] = useState<DateRange | undefined>()

  const rangeLabel =
    customRange != null
      ? `${format(customRange.start, 'LLL dd, y')} - ${format(customRange.end, 'LLL dd, y')}`
      : 'Pick a date'

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Select
        value={period}
        onValueChange={(value) => {
          onPeriodChange(value as SalesPeriod)
          if (value !== 'custom') setRangeOpen(false)
        }}
      >
        <SelectTrigger
          size="sm"
          aria-label={ariaLabel}
          className={periodTriggerClass}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="today">{SALES_PERIOD_LABELS.today}</SelectItem>
          <SelectItem value="last7days">{SALES_PERIOD_LABELS.last7days}</SelectItem>
          <SelectItem value="last30days">{SALES_PERIOD_LABELS.last30days}</SelectItem>
          <SelectItem value="thisMonth">{SALES_PERIOD_LABELS.thisMonth}</SelectItem>
          <SelectItem value="custom">Custom date</SelectItem>
        </SelectContent>
      </Select>

      {period === 'custom' && (
        <Popover
          open={rangeOpen}
          onOpenChange={(open) => {
            setRangeOpen(open)
            if (open) {
              setDraftRange(
                customRange
                  ? { from: customRange.start, to: customRange.end }
                  : undefined,
              )
            }
          }}
        >
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={`${periodTriggerClass} max-w-52 justify-start gap-1.5 px-2.5`}
            >
              <CalendarIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{rangeLabel}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto max-w-[calc(100vw-2rem)] overflow-x-auto p-0" align="start">
            <Calendar
              mode="range"
              numberOfMonths={2}
              defaultMonth={draftRange?.from ?? customRange?.start}
              selected={draftRange}
              onSelect={(range) => {
                setDraftRange(range)
                if (range?.from && range?.to) {
                  onCustomRangeChange({ start: range.from, end: range.to })
                  setRangeOpen(false)
                }
              }}
              disabled={{ after: new Date() }}
            />
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}

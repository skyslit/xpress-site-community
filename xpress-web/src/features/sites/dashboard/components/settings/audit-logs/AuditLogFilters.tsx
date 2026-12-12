import { useState } from 'react'
import { endOfDay, format, startOfDay, subDays, subHours } from 'date-fns'
import { CalendarIcon, XIcon } from 'lucide-react'
import type { DateRange } from 'react-day-picker'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { AuditLogFilterOptions } from '@/features/sites/api/audit-logs.schemas'
import { actionLabel, actorLabel, resourceTypeLabel } from '../../../lib/audit-log-labels'

/** Must match the TTL index on audit_logs in xpress-site-app/database-setup. */
export const RETENTION_DAYS = 90

/** 'all' covers the whole log, which keeps RETENTION_DAYS of changes. */
export type AuditDatePreset = 'all' | '24h' | '7d' | '30d' | 'custom'

export type AuditLogFilterState = {
  range: AuditDatePreset
  from?: string
  to?: string
  resourceType?: string
  resourceId?: string
  action?: string
  actorId?: string
}

const PRESETS: Array<{ value: AuditDatePreset; label: string }> = [
  { value: 'all', label: `Last ${RETENTION_DAYS} days` },
  { value: '24h', label: 'Last 24 hours' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'custom', label: 'Custom dates' },
]

/** Start of a preset range, computed when the preset is picked so the query stays stable. */
const presetFrom = (preset: AuditDatePreset): string | undefined => {
  const now = new Date()
  switch (preset) {
    case '24h':
      return subHours(now, 24).toISOString()
    case '7d':
      return subDays(now, 7).toISOString()
    case '30d':
      return subDays(now, 30).toISOString()
    default:
      return undefined
  }
}

const ALL = 'all'
const triggerClass = 'h-9 min-w-0 bg-white text-sm dark:bg-card'

type AuditLogFiltersProps = {
  value: AuditLogFilterState
  options: AuditLogFilterOptions | undefined
  onChange: (next: AuditLogFilterState) => void
}

export const AuditLogFilters = ({ value, options, onChange }: AuditLogFiltersProps) => {
  const [rangeOpen, setRangeOpen] = useState(false)
  const [draftRange, setDraftRange] = useState<DateRange | undefined>()

  const set = (patch: Partial<AuditLogFilterState>) => onChange({ ...value, ...patch })
  const hasFilters =
    value.range !== 'all' || value.resourceType || value.resourceId || value.action || value.actorId

  const customLabel =
    value.range === 'custom' && value.from && value.to
      ? `${format(new Date(value.from), 'd MMM yyyy')} – ${format(new Date(value.to), 'd MMM yyyy')}`
      : 'Pick dates'

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={value.range}
        onValueChange={(next) => {
          const preset = next as AuditDatePreset
          if (preset === 'custom') {
            set({ range: 'custom', from: undefined, to: undefined })
            setDraftRange(undefined)
            setRangeOpen(true)
            return
          }
          set({ range: preset, from: presetFrom(preset), to: undefined })
        }}
      >
        <SelectTrigger className={triggerClass} aria-label="Date range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PRESETS.map((preset) => (
            <SelectItem key={preset.value} value={preset.value}>
              {preset.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {value.range === 'custom' && (
        <Popover open={rangeOpen} onOpenChange={setRangeOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" className={`${triggerClass} gap-1.5`}>
              <CalendarIcon className="size-4" aria-hidden="true" />
              {customLabel}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto max-w-[calc(100vw-2rem)] overflow-x-auto p-0" align="start">
            <Calendar
              mode="range"
              numberOfMonths={2}
              selected={draftRange}
              defaultMonth={draftRange?.from ?? (value.from ? new Date(value.from) : undefined)}
              onSelect={(range) => {
                setDraftRange(range)
                if (range?.from && range?.to) {
                  set({
                    range: 'custom',
                    from: startOfDay(range.from).toISOString(),
                    to: endOfDay(range.to).toISOString(),
                  })
                  setRangeOpen(false)
                }
              }}
              disabled={[{ after: new Date() }, { before: subDays(new Date(), RETENTION_DAYS) }]}
            />
          </PopoverContent>
        </Popover>
      )}

      <Select
        value={value.resourceType ?? ALL}
        onValueChange={(next) =>
          set({ resourceType: next === ALL ? undefined : next, resourceId: undefined })
        }
      >
        <SelectTrigger className={triggerClass} aria-label="Resource">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All resources</SelectItem>
          {(options?.resourceTypes ?? []).map((type) => (
            <SelectItem key={type} value={type}>
              {resourceTypeLabel(type)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={value.action ?? ALL} onValueChange={(next) => set({ action: next === ALL ? undefined : next })}>
        <SelectTrigger className={triggerClass} aria-label="Action">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All actions</SelectItem>
          {(options?.actions ?? []).map((action) => (
            <SelectItem key={action} value={action}>
              {actionLabel(action)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={value.actorId ?? ALL} onValueChange={(next) => set({ actorId: next === ALL ? undefined : next })}>
        <SelectTrigger className={`${triggerClass} max-w-64`} aria-label="Changed by">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Anyone</SelectItem>
          {(options?.actors ?? []).map((actor) => (
            <SelectItem key={`${actor.type}-${actor.id}`} value={actor.id}>
              {actorLabel(actor)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {value.resourceId && (
        <span className="inline-flex h-9 items-center gap-1 rounded-md border border-border bg-white pr-1 pl-3 text-sm dark:bg-card">
          {value.resourceType ? resourceTypeLabel(value.resourceType) : 'Item'} history
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            aria-label="Show all items"
            onClick={() => set({ resourceId: undefined })}
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </Button>
        </span>
      )}

      {hasFilters && (
        <Button type="button" variant="ghost" className="h-9 cursor-pointer" onClick={() => onChange({ range: 'all' })}>
          Clear filters
        </Button>
      )}
    </div>
  )
}

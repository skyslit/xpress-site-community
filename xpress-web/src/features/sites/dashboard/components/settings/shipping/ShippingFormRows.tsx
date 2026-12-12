import type { LucideIcon } from 'lucide-react'
import { ChevronRightIcon, MinusIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { ConditionalRateEntry } from '../../../lib/shipping-delivery'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type ShippingToggleRowProps = {
  id: string
  title: string
  subtitle?: string
  checked: boolean
  disabled?: boolean
  icon?: LucideIcon
  onCheckedChange: (checked: boolean) => void
}

export const ShippingToggleRow = ({
  id,
  title,
  subtitle,
  checked,
  disabled,
  icon: Icon,
  onCheckedChange,
}: ShippingToggleRowProps) => (
  <div
    className={cn(
      'flex items-center gap-3 px-4 py-3.5 transition-colors',
      !disabled && 'hover:bg-muted/40',
    )}
  >
    {Icon && (
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors',
          checked ? 'bg-action/10 text-action' : 'bg-muted/80 text-muted-foreground',
        )}
      >
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
    )}
    <div className="min-w-0 flex-1 space-y-0.5">
      <Label htmlFor={id} className="text-sm font-medium text-foreground">
        {title}
      </Label>
      {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
    </div>
    <Switch
      id={id}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onCheckedChange}
      aria-label={title}
    />
  </div>
)

type ShippingNavRowProps = {
  title: string
  subtitle: string
  icon?: LucideIcon
  onClick: () => void
}

export const ShippingNavRow = ({
  title,
  subtitle,
  icon: Icon,
  onClick,
}: ShippingNavRowProps) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    {Icon && (
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-action/10 text-action">
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
    )}
    <div className="min-w-0 flex-1 space-y-0.5">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground">{subtitle}</p>
    </div>
    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </button>
)

type ShippingActionRowProps = {
  label: string
  destructive?: boolean
  onClick: () => void
}

export const ShippingActionRow = ({
  label,
  destructive,
  onClick,
}: ShippingActionRowProps) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-medium transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      destructive ? 'text-destructive' : 'text-action',
    )}
  >
    {label}
    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </button>
)

type FeeRateCardProps = {
  title: string
  idPrefix: string
  removable?: boolean
  onRemove?: () => void
  entry: ConditionalRateEntry
  isIndia: boolean
  onChange: (field: 'withinDistrict' | 'withinState' | 'outOfState', value: string) => void
}

export const FeeRateCard = ({
  title,
  idPrefix,
  removable,
  onRemove,
  entry,
  isIndia,
  onChange,
}: FeeRateCardProps) => (
  <div className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5">
      <p className="text-sm font-medium text-foreground">{title}</p>
      {removable ? (
        <button
          type="button"
          onClick={onRemove}
          className="flex size-5 cursor-pointer items-center justify-center rounded-full bg-destructive text-destructive-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Remove ${title}`}
        >
          <MinusIcon className="size-3" />
        </button>
      ) : null}
    </div>
    {isIndia ? (
      <div className="grid gap-3 px-4 py-3 sm:grid-cols-3">
        <CurrencyInput
          id={`${idPrefix}-district`}
          label="Within district"
          value={entry.withinDistrict}
          onChange={(value) => onChange('withinDistrict', value)}
        />
        <CurrencyInput
          id={`${idPrefix}-state`}
          label="Within state"
          value={entry.withinState}
          onChange={(value) => onChange('withinState', value)}
        />
        <CurrencyInput
          id={`${idPrefix}-out`}
          label="Out of state"
          value={entry.outOfState}
          onChange={(value) => onChange('outOfState', value)}
        />
      </div>
    ) : (
      <div className="px-4 py-3">
        <CurrencyInput
          id={`${idPrefix}-fee`}
          label="Shipping fee"
          value={entry.withinDistrict}
          onChange={(value) => onChange('withinDistrict', value)}
        />
      </div>
    )}
  </div>
)

export const CurrencyInput = ({
  id,
  label,
  value,
  onChange,
  placeholder = '0.00',
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) => {
  const { currencySymbol } = useSiteDashboardContext()

  return (
  <div className="space-y-1.5">
    <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
      {label}
    </Label>
    <div className="flex items-center gap-1.5 rounded-lg border border-input bg-muted/30 px-3">
      <span className="text-sm text-muted-foreground">{currencySymbol}</span>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
        placeholder={placeholder}
        className="border-0 bg-transparent px-0 focus-visible:ring-0"
      />
    </div>
  </div>
  )
}

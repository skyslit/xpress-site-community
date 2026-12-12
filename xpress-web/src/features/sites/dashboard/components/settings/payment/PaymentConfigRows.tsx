import type { LucideIcon } from 'lucide-react'
import { PencilIcon } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type PaymentConfigToggleRowProps = {
  title: string
  subtitle: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
  id: string
  /** Lucide icon component, or image URL (e.g. brand SVG). */
  icon?: LucideIcon | string
}

export const PaymentConfigToggleRow = ({
  title,
  subtitle,
  checked,
  disabled,
  onCheckedChange,
  id,
  icon,
}: PaymentConfigToggleRowProps) => {
  const Icon = typeof icon === 'string' ? null : icon
  const iconSrc = typeof icon === 'string' ? icon : null

  const toggle = () => {
    if (disabled) return
    onCheckedChange(!checked)
  }

  return (
    <div
      role="switch"
      id={id}
      aria-checked={checked}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      className={cn(
        'flex w-full items-center gap-3 px-4 py-3.5 transition-colors outline-none focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        disabled ? 'opacity-60' : 'cursor-pointer hover:bg-muted/40',
      )}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          toggle()
        }
      }}
    >
      {icon ? (
        <span
          className={cn(
            'pointer-events-none flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors',
            checked ? 'bg-action/10 text-action' : 'bg-muted/80 text-muted-foreground',
          )}
        >
          {iconSrc ? (
            <img src={iconSrc} alt="" className="size-4.5" aria-hidden="true" />
          ) : Icon ? (
            <Icon className="size-4.5" aria-hidden="true" />
          ) : null}
        </span>
      ) : null}
      <div className="pointer-events-none min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
      <Switch
        checked={checked}
        disabled={disabled}
        tabIndex={-1}
        className="shrink-0"
        onCheckedChange={onCheckedChange}
        onClick={(e) => e.stopPropagation()}
        aria-hidden
      />
    </div>
  )
}

type PaymentConfigValueRowProps = {
  amountPreview: string
  label: string
  onModify: () => void
  icon?: LucideIcon
}

export const PaymentConfigValueRow = ({
  amountPreview,
  label,
  onModify,
  icon: Icon,
}: PaymentConfigValueRowProps) => (
  <div className="mx-4 my-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-3 transition-colors hover:bg-muted/60">
    <div className="flex min-w-0 items-center gap-3">
      {Icon && (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700">
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
      )}
      <div>
        <p className="text-base font-semibold text-foreground">{amountPreview}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
    <Button variant="outline" size="sm" onClick={onModify} className="gap-1.5">
      <PencilIcon className="size-3.5" aria-hidden="true" />
      Modify
    </Button>
  </div>
)

type PaymentConfigSummaryCardProps = {
  title: string
  chargeText: string
  prePaymentText?: string | null
  icon: LucideIcon
  badgeImages?: { src: string; alt: string }[]
}

/** Checkout-style preview of how the payment option appears to customers. */
export const PaymentConfigSummaryCard = ({
  title,
  chargeText,
  prePaymentText,
  icon: Icon,
  badgeImages,
}: PaymentConfigSummaryCardProps) => (
  <div className="-mx-1 rounded-xl bg-[#EAEAEA] px-4 py-6 sm:mx-0 sm:px-7 sm:py-7">
    <div className="rounded-[11px] bg-white px-3 py-3 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#F2F2F7]">
          <Icon className="size-5 text-[#111827]" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm font-semibold text-[#111827]">{title}</p>
          <p className="text-xs font-medium text-[#D08A25]">{chargeText}</p>
          {prePaymentText ? (
            <p className="text-xs font-medium text-[#D08A25]">{prePaymentText}</p>
          ) : null}
          {badgeImages && badgeImages.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-2">
              {badgeImages.map(({ src, alt }) => (
                <img
                  key={alt}
                  src={src}
                  alt={alt}
                  className="h-4.5 w-auto object-contain"
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  </div>
)

type PaymentConnectedAccountCardProps = {
  title: string
  subtitle?: string
  icon?: LucideIcon
  actionLabel?: string
  onAction?: () => void
  actionLoading?: boolean
}

export const PaymentConnectedAccountCard = ({
  title,
  subtitle,
  icon: Icon,
  actionLabel,
  onAction,
  actionLoading,
}: PaymentConnectedAccountCardProps) => (
  <div className="overflow-hidden rounded-xl border border-emerald-500/20 bg-emerald-500/5 transition-colors hover:bg-emerald-500/[0.07]">
    <div className="flex items-center gap-3 px-4 py-3.5">
      {Icon && (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700">
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-2 py-0.5 text-xs text-emerald-700 ring-1 ring-emerald-500/20">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Connected
          </span>
        </div>
        {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
    {actionLabel && onAction ? (
      <div className="border-t border-emerald-500/15">
        <Button
          type="button"
          variant="ghost"
          loading={actionLoading}
          className="h-auto w-full justify-center rounded-none px-4 py-3 text-[13px] font-medium text-action"
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      </div>
    ) : null}
  </div>
)

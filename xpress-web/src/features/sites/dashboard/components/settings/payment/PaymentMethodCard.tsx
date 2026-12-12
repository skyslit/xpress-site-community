import { BanknoteIcon, CreditCardIcon, SmartphoneIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import {
  buildFeatureBullets,
  isChargeFeatureBullet,
  paymentMethodBadgeFlags,
  type PaymentMethodRow,
} from '@/features/sites/lib/payment-methods'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'
import upiBadgeImage from '@/assets/images/payment/upi.png'
import rupayBadgeImage from '@/assets/images/payment/rupay-card.png'

type PaymentMethodCardProps = {
  row: PaymentMethodRow
  variant: 'active' | 'available'
  connecting?: boolean
  onToggle: (enabled: boolean) => void
  onPrimaryAction: () => void
  onReconnect?: () => void
}

export const PaymentMethodCard = ({
  row,
  variant,
  connecting = false,
  onToggle,
  onPrimaryAction,
  onReconnect,
}: PaymentMethodCardProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  const { kind, method, displayName, description, statusDetail, catalog } = row
  const Icon =
    kind === 'cod' ? BanknoteIcon : kind === 'upi' ? SmartphoneIcon : CreditCardIcon
  const bullets = variant === 'active' ? buildFeatureBullets(method, currencySymbol) : []
  const needsConnect = (kind === 'catalog' || kind === 'upi') && !method.isConnected
  const isCenteredSetup = variant === 'available' && needsConnect
  const setupLabel =
    kind === 'upi' ? 'Connect' : kind === 'catalog' ? 'Set Up Online Payment' : 'Configure'
  const reconnectLabel =
    kind === 'upi'
      ? 'Reconnect UPI'
      : `Reconnect ${catalog?.name || displayName}`
  const { showUpi: showUpiBadge, showRupay: showRupayBadge } = paymentMethodBadgeFlags(
    kind,
    method,
    catalog,
  )

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {isCenteredSetup ? (
        <div className="flex flex-col items-center gap-3 px-4 pt-6 pb-3 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-muted/80">
            <Icon className="size-[22px] text-muted-foreground" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">{displayName}</p>
            <p className="mx-auto max-w-[240px] text-xs text-muted-foreground">
              {description}
            </p>
          </div>
          {(showUpiBadge || showRupayBadge) && (
            <PaymentBadges
              centered
              showUpi={showUpiBadge}
              showRupay={showRupayBadge}
            />
          )}
        </div>
      ) : (
        <div className="flex items-start gap-3 px-4 py-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted/80">
            <Icon className="size-[22px] text-foreground" aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-foreground">{displayName}</p>
                <p className="text-xs text-muted-foreground">
                  {variant === 'active' && statusDetail ? statusDetail : description}
                </p>
              </div>
              <Switch
                checked={method.isEnabled}
                disabled={needsConnect}
                onCheckedChange={onToggle}
                aria-label={`Enable ${displayName}`}
              />
            </div>

            {bullets.length > 0 && (
              <ul className="space-y-0.5">
                {bullets.map((feature) => (
                  <li
                    key={feature}
                    className={cn(
                      'text-xs text-muted-foreground',
                      isChargeFeatureBullet(feature) && 'font-medium text-amber-700',
                    )}
                  >
                    - {feature}
                  </li>
                ))}
              </ul>
            )}

            {variant === 'active' && (showUpiBadge || showRupayBadge) && (
              <PaymentBadges showUpi={showUpiBadge} showRupay={showRupayBadge} />
            )}
          </div>
        </div>
      )}

      {variant === 'available' ? (
        <div className="mt-auto flex justify-center border-t border-border px-4 py-3">
          <Button
            type="button"
            variant="action"
            size="xs"
            loading={connecting}
            onClick={onPrimaryAction}
            className="h-auto rounded-full bg-[#216ADE] px-4 py-1.5 font-inter font-semibold text-white hover:bg-[#216ADE]/90"
          >
            {setupLabel}
          </Button>
        </div>
      ) : (
        <div
          className={cn(
            'mt-auto border-t border-border',
            onReconnect && 'flex flex-col lg:flex-row',
          )}
        >
          {onReconnect && (
            <Button
              variant="ghost"
              loading={connecting}
              className="h-auto w-full justify-center rounded-none border-0 px-4 py-3 text-[13px] font-medium text-muted-foreground lg:flex-1"
              onClick={onReconnect}
            >
              {reconnectLabel}
            </Button>
          )}
          <Button
            variant="ghost"
            className={cn(
              'h-auto w-full justify-center rounded-none border-0 px-4 py-3 text-[13px] font-medium text-action',
              onReconnect &&
                'border-t border-border lg:flex-1 lg:border-t-0 lg:border-l',
            )}
            onClick={onPrimaryAction}
          >
            Edit Configuration
          </Button>
        </div>
      )}
    </div>
  )
}

const PaymentBadges = ({
  centered = false,
  showUpi,
  showRupay,
}: {
  centered?: boolean
  showUpi: boolean
  showRupay: boolean
}) => (
  <div
    className={cn(
      'mt-2 flex flex-wrap items-center gap-1.5',
      centered ? 'justify-center' : 'mb-2 justify-start',
    )}
  >
    {showUpi ? (
      <img src={upiBadgeImage} alt="UPI" className="h-6 w-auto object-contain" />
    ) : null}
    {showRupay ? (
      <img src={rupayBadgeImage} alt="RuPay" className="h-6 w-auto object-contain" />
    ) : null}
  </div>
)

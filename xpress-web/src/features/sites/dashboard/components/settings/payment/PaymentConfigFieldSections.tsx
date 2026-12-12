import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SettingsCard } from '../../settings/SettingsCard'
import {
  PaymentConfigToggleRow,
  PaymentConfigValueRow,
} from './PaymentConfigRows'
import { PAYMENT_INSTRUMENTS } from '@/features/sites/lib/payment-methods'
import { cn } from '@/lib/utils'

type DraftPatch = {
  label?: string
  description?: string
  sortOrder?: string
  acceptedPaymentIds?: string[]
  usingAcceptedOverride?: boolean
  prePaymentEnabled?: boolean
  upiRequireTransactionId?: boolean
}

type AppearanceProps = {
  methodId: string
  label: string
  description: string
  titlePlaceholder: string
  subtitlePlaceholder: string
  onChange: (patch: DraftPatch) => void
}

export const PaymentAppearanceSection = ({
  methodId,
  label,
  description,
  titlePlaceholder,
  subtitlePlaceholder,
  onChange,
}: AppearanceProps) => (
  <SettingsCard title="Appearance" divided={false}>
    <div className="space-y-4 px-4 py-4">
      <p className="text-xs text-muted-foreground">
        Shown to customers at checkout for this payment method.
      </p>
      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground" htmlFor={`${methodId}-title`}>
          Title
        </label>
        <Input
          id={`${methodId}-title`}
          value={label}
          onChange={(event) => onChange({ label: event.target.value })}
          placeholder={titlePlaceholder}
        />
      </div>
      <div className="space-y-2">
        <label
          className="text-sm font-medium text-foreground"
          htmlFor={`${methodId}-subtitle`}
        >
          Subtitle
        </label>
        <Textarea
          id={`${methodId}-subtitle`}
          value={description}
          onChange={(event) => onChange({ description: event.target.value })}
          placeholder={subtitlePlaceholder}
          rows={3}
        />
      </div>
    </div>
  </SettingsCard>
)

type CodProps = {
  hasOnline: boolean
  prePaymentEnabled: boolean
  prePreview: string
  onChange: (patch: DraftPatch) => void
  onEditAmount: () => void
}

export const PaymentCodOptions = ({
  hasOnline,
  prePaymentEnabled,
  prePreview,
  onChange,
  onEditAmount,
}: CodProps) => (
  <>
    <PaymentConfigToggleRow
      id="cod-pre-payment"
      title="Require Pre-Payment"
      subtitle={
        hasOnline
          ? 'Ask customers to pay a portion online before delivery'
          : 'Enable an online payment method to use pre-payment'
      }
      checked={hasOnline && prePaymentEnabled}
      disabled={!hasOnline}
      onCheckedChange={(checked) => onChange({ prePaymentEnabled: checked })}
    />
    {hasOnline && prePaymentEnabled ? (
      <PaymentConfigValueRow
        amountPreview={prePreview}
        label="Pre-payment amount"
        onModify={onEditAmount}
      />
    ) : null}
  </>
)

type UpiProps = {
  requireTransactionId: boolean
  onChange: (patch: DraftPatch) => void
}

export const PaymentUpiOptions = ({ requireTransactionId, onChange }: UpiProps) => (
  <PaymentConfigToggleRow
    id="upi-require-transaction-id"
    title="Require transaction ID at checkout"
    subtitle="Customers must enter their UPI transaction ID when paying"
    checked={requireTransactionId}
    onCheckedChange={(checked) => onChange({ upiRequireTransactionId: checked })}
  />
)

type CatalogProps = {
  sortOrder: string
  acceptedPaymentIds: string[]
  usingAcceptedOverride: boolean
  acceptedSummary: string
  onChange: (patch: DraftPatch) => void
}

export const PaymentCatalogOptions = ({
  sortOrder,
  acceptedPaymentIds,
  usingAcceptedOverride,
  acceptedSummary,
  onChange,
}: CatalogProps) => (
  <>
    <SettingsCard title="Sort order" divided={false}>
      <div className="space-y-2 px-4 py-4">
        <p className="text-xs text-muted-foreground">
          Lower numbers appear first among online payments.
        </p>
        <Input
          value={sortOrder}
          onChange={(event) => onChange({ sortOrder: event.target.value })}
          inputMode="numeric"
        />
      </div>
    </SettingsCard>

    <SettingsCard title="Accepted payments" divided={false}>
      <div className="space-y-3 px-4 py-4">
        <p className="text-xs text-muted-foreground">{acceptedSummary}</p>
        {usingAcceptedOverride ? (
          <Button
            type="button"
            variant="link"
            className="h-auto px-0"
            onClick={() =>
              onChange({
                usingAcceptedOverride: false,
                acceptedPaymentIds: [],
              })
            }
          >
            Use catalog default
          </Button>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {PAYMENT_INSTRUMENTS.map((option) => {
            const selected = acceptedPaymentIds.includes(option.id)
            return (
              <button
                key={option.id}
                type="button"
                className={cn(
                  'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  selected
                    ? 'border-action bg-action/10 text-action'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted/50',
                )}
                onClick={() => {
                  const nextIds = selected
                    ? acceptedPaymentIds.filter((id) => id !== option.id)
                    : [...acceptedPaymentIds, option.id]
                  onChange({
                    usingAcceptedOverride: true,
                    acceptedPaymentIds: nextIds,
                  })
                }}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>
    </SettingsCard>
  </>
)

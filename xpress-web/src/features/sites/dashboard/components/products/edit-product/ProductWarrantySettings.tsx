import { RotateCcwIcon, ShieldIcon } from 'lucide-react'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  MAX_RETURN_DAYS,
  WARRANTY_NOTE_MAX_LENGTH,
} from '@/features/sites/api/trade-policies.schemas'
import { PaymentConfigToggleRow } from '../../settings/payment/PaymentConfigRows'
import { WarrantyPeriodInput } from '../../settings/returns/WarrantyPeriodInput'
import type { NewProductFormState } from '@/features/sites/lib/new-product-form'

type ProductWarrantySettingsProps = {
  form: NewProductFormState
  onChange: (patch: Partial<NewProductFormState>) => void
}

export const ProductWarrantySettings = ({ form, onChange }: ProductWarrantySettingsProps) => (
  <div className="divide-y divide-border border-t border-border">
    <PaymentConfigToggleRow
      id="use-product-warranty"
      icon={ShieldIcon}
      title="Use product warranty"
      subtitle="Override the store default warranty for this product"
      checked={form.useProductWarranty}
      onCheckedChange={(useProductWarranty) => onChange({ useProductWarranty })}
    />
    {!form.useProductWarranty ? (
      <p className="px-4 py-3 text-xs text-muted-foreground">
        Store warranty policy applies. Configure defaults in store settings.
      </p>
    ) : (
      <div className="space-y-4 px-4 py-4">
        <Field>
          <FieldLabel htmlFor="warranty-period">Warranty period</FieldLabel>
          <WarrantyPeriodInput
            id="warranty-period"
            value={form.warrantyPeriod}
            unit={form.warrantyUnit}
            onChange={({ value, unit }) =>
              onChange({ warrantyPeriod: value, warrantyUnit: unit })
            }
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="warranty-note">Warranty note</FieldLabel>
          <FieldDescription className="text-xs">Optional note shown on the product page.</FieldDescription>
          <Textarea
            id="warranty-note"
            value={form.warrantyNote}
            maxLength={WARRANTY_NOTE_MAX_LENGTH}
            onChange={(e) => onChange({ warrantyNote: e.target.value })}
            placeholder="Covers manufacturing defects only."
            rows={3}
          />
        </Field>
      </div>
    )}

    <PaymentConfigToggleRow
      id="use-product-return-policy"
      icon={RotateCcwIcon}
      title="Product returns"
      subtitle="Override the store default return policy for this product"
      checked={form.useProductReturnPolicy}
      onCheckedChange={(useProductReturnPolicy) => onChange({ useProductReturnPolicy })}
    />
    {!form.useProductReturnPolicy ? (
      <p className="px-4 py-3 text-xs text-muted-foreground">
        Store return policy applies. Configure defaults in store settings.
      </p>
    ) : (
      <div className="space-y-4 px-4 py-4">
        <Field>
          <FieldLabel htmlFor="return-window-days">Return window</FieldLabel>
          <div className="relative">
            <Input
              id="return-window-days"
              inputMode="numeric"
              value={form.returnWindowDays}
              maxLength={3}
              onChange={(e) =>
                onChange({ returnWindowDays: e.target.value.replace(/\D/g, '') })
              }
              placeholder="E.g. 30"
              className="pr-14 font-inter tabular-nums"
              autoComplete="off"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
              days
            </span>
          </div>
          <FieldDescription className="text-xs">
            Number of days customers have to return this product (1–{MAX_RETURN_DAYS})
          </FieldDescription>
        </Field>
      </div>
    )}
  </div>
)

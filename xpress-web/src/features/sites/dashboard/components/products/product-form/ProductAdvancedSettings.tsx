import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  BanknoteIcon,
  PenLineIcon,
  SparklesIcon,
  StarIcon,
  TagIcon,
} from 'lucide-react'
import { siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CouponSelectCards } from '../../settings/coupons/CouponSelectCards'
import { PaymentConfigToggleRow } from '../../settings/payment/PaymentConfigRows'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'
import { useTaxSettings } from '../../../hooks/useTaxSettings'
import { useTradePolicies } from '../../../hooks/useTradePolicies'
import {
  DEFAULT_CUSTOMISATION_LABEL,
  sanitizeDecimalInput,
  type NewProductFormState,
  type TriStateValue,
} from '@/features/sites/lib/new-product-form'
import { TriStateOptionRow } from './TriStateOptionRow'

const HANDLING_FEE_TYPE_OPTIONS = [
  {
    value: 'fixed' as const,
    label: 'Fixed',
    description: 'Charge once per product, regardless of quantity',
  },
  {
    value: 'per_qty' as const,
    label: 'Per quantity',
    description: 'Charge for each unit ordered',
  },
]

type ProductAdvancedSettingsProps = {
  form: NewProductFormState
  onChange: (patch: Partial<NewProductFormState>) => void
}

const CART_OPTION_LABELS: Partial<Record<TriStateValue, string>> = {
  false: 'Enable',
  true: 'Disable',
}

const PRICE_OPTION_LABELS: Partial<Record<TriStateValue, string>> = {
  false: 'Show',
  true: 'Hide',
}

const leavesNoCheckoutOption = (
  whatsappEnquiryEnabled: TriStateValue,
  disableCart: TriStateValue,
  storeWhatsappEnabled: boolean,
  storeCartDisabled: boolean,
): boolean => {
  const whatsappOn =
    whatsappEnquiryEnabled === 'default'
      ? storeWhatsappEnabled
      : whatsappEnquiryEnabled === 'true'
  const cartDisabled =
    disableCart === 'default' ? storeCartDisabled : disableCart === 'true'
  return cartDisabled && !whatsappOn
}

export const ProductAdvancedSettings = ({ form, onChange }: ProductAdvancedSettingsProps) => {
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const { site, siteCountry } = useSiteDashboardContext()
  const { data: taxSettings } = useTaxSettings(site.siteId)
  const { data: tradePolicies } = useTradePolicies(site.siteId)
  const [taxGateOpen, setTaxGateOpen] = useState(false)
  const isIndia = siteCountry.isIndia
  const taxLabel = siteCountry.taxLabel

  const storeWhatsappEnabled = tradePolicies?.whatsappEnquiryEnabled === true
  const storeCartDisabled = tradePolicies?.disableCartGlobally === true

  const handleUseProductTaxChange = (checked: boolean) => {
    if (checked) {
      if (!taxSettings) return
      if (!taxSettings.gstEnabled) {
        setTaxGateOpen(true)
        return
      }
    }
    onChange({ useProductTaxSettings: checked })
  }

  const handleWhatsappEnquiryEnabledChange = (value: TriStateValue) => {
    if (
      leavesNoCheckoutOption(
        value,
        form.disableCart,
        storeWhatsappEnabled,
        storeCartDisabled,
      )
    ) {
      toast.error(
        'You need to keep at least one way for customers to place an enquiry or order. Since Cart is currently disabled, WhatsApp Enquiry must remain enabled.',
      )
      return
    }
    onChange({ whatsappEnquiryEnabled: value })
  }

  const handleDisableCartChange = (value: TriStateValue) => {
    if (
      leavesNoCheckoutOption(
        form.whatsappEnquiryEnabled,
        value,
        storeWhatsappEnabled,
        storeCartDisabled,
      )
    ) {
      toast.error(
        'You need to keep at least one way for customers to place an enquiry or order. Since WhatsApp Enquiry is currently disabled, Cart must remain enabled.',
      )
      return
    }

    onChange({
      disableCart: value,
      disablePrice: value === 'true' ? form.disablePrice : 'default',
    })
  }

  return (
    <div className="divide-y divide-border">
      {!form.isDigital ? (
        <PaymentConfigToggleRow
          id="is-customisable"
          icon={PenLineIcon}
          title="This product is customisable"
          subtitle="Let people customise this order while checking out"
          checked={form.isCustomisable}
          onCheckedChange={(checked) =>
            onChange({
              isCustomisable: checked,
              customisationRequired: checked ? form.customisationRequired : false,
              ...(checked
                ? {
                    customisationLabel:
                      form.customisationLabel.trim() || DEFAULT_CUSTOMISATION_LABEL,
                  }
                : {}),
            })
          }
        />
      ) : null}

      {!form.isDigital && form.isCustomisable ? (
        <div className="space-y-3 px-4 py-4">
          <Field>
            <FieldLabel htmlFor="customisation-label">Customisation Label</FieldLabel>
            <FieldDescription className="text-xs">
              This text will appear as a prompt for customers when they add this product to cart
            </FieldDescription>
            <Input
              id="customisation-label"
              value={form.customisationLabel}
              onChange={(e) => onChange({ customisationLabel: e.target.value })}
              placeholder="e.g., What would you like to customise?"
              autoComplete="off"
            />
          </Field>
          <div className="space-y-1">
            <Label className="w-fit cursor-pointer gap-2.5 font-normal transition-opacity hover:opacity-80">
              <Checkbox
                id="customisation-required"
                checked={form.customisationRequired}
                onCheckedChange={(checked) => onChange({ customisationRequired: checked === true })}
              />
              <span className="text-sm text-foreground">Mark as mandatory</span>
            </Label>
            <FieldDescription className="pl-6 text-xs">
              Customers must provide customisation details to complete the order
            </FieldDescription>
          </div>
        </div>
      ) : null}

      <PaymentConfigToggleRow
        id="use-product-tax"
        icon={SparklesIcon}
        title="Custom tax settings"
        subtitle={`Override store ${taxLabel} settings for this product`}
        checked={form.useProductTaxSettings}
        onCheckedChange={handleUseProductTaxChange}
      />

      {form.useProductTaxSettings ? (
        <div className="space-y-4 px-4 py-4">
          <Field>
            <FieldLabel htmlFor="gst-rate">{taxLabel} rate (%)</FieldLabel>
            <Input
              id="gst-rate"
              inputMode="decimal"
              className="font-inter tabular-nums"
              value={form.gstRate}
              onChange={(e) => onChange({ gstRate: sanitizeDecimalInput(e.target.value) })}
              placeholder="18"
              autoComplete="off"
            />
          </Field>
          {isIndia ? (
            <Field>
              <FieldLabel htmlFor="hsn-sac">HSN / SAC code</FieldLabel>
              <Input
                id="hsn-sac"
                value={form.hsnSacCode}
                onChange={(e) => onChange({ hsnSacCode: e.target.value })}
                placeholder="Enter HSN or SAC code"
                autoComplete="off"
              />
            </Field>
          ) : null}
          <Label className="w-fit cursor-pointer gap-2.5 font-normal transition-opacity hover:opacity-80">
            <Checkbox
              id="price-includes-tax"
              checked={form.priceIncludesTax}
              onCheckedChange={(checked) => onChange({ priceIncludesTax: checked === true })}
            />
            <span className="text-sm text-foreground">Price includes tax</span>
          </Label>
        </div>
      ) : null}

      <PaymentConfigToggleRow
        id="handling-fee"
        icon={BanknoteIcon}
        title="Enable handling fee"
        subtitle="Add a fee when customers order this product"
        checked={form.handlingFeeEnabled}
        onCheckedChange={(checked) => onChange({ handlingFeeEnabled: checked })}
      />

      {form.handlingFeeEnabled ? (
        <div className="space-y-4 px-4 py-4">
          <Field>
            <FieldLabel htmlFor="handling-fee-amount">Fee amount</FieldLabel>
            <Input
              id="handling-fee-amount"
              inputMode="decimal"
              className="font-inter tabular-nums"
              value={form.handlingFeeAmount}
              onChange={(e) =>
                onChange({ handlingFeeAmount: sanitizeDecimalInput(e.target.value) })
              }
              placeholder="20"
              autoComplete="off"
            />
            <FieldDescription className="text-xs">
              Amount charged as handling fee
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Charge type</FieldLabel>
            <CouponSelectCards
              legend="Charge type"
              options={HANDLING_FEE_TYPE_OPTIONS}
              value={form.handlingFeeType}
              onChange={(value) => onChange({ handlingFeeType: value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="handling-fee-note">Note</FieldLabel>
            <Textarea
              id="handling-fee-note"
              value={form.handlingFeeNote}
              onChange={(e) => onChange({ handlingFeeNote: e.target.value })}
              placeholder="e.g. Packing and processing charge"
              rows={3}
            />
            <FieldDescription className="text-xs">
              Optional note shown with this handling fee
            </FieldDescription>
          </Field>
        </div>
      ) : null}

      <div>
        <p className="px-4 pt-4 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Display &amp; badges
        </p>
        <PaymentConfigToggleRow
          id="is-new"
          icon={StarIcon}
          title="Mark as new"
          subtitle='Show a "New" badge on this product'
          checked={form.isNew}
          onCheckedChange={(checked) => onChange({ isNew: checked })}
        />
        <PaymentConfigToggleRow
          id="is-on-sale"
          icon={TagIcon}
          title="Mark on sale"
          subtitle="Highlight this product as on sale"
          checked={form.isOnSale}
          onCheckedChange={(checked) => onChange({ isOnSale: checked })}
        />
      </div>

      <div>
        <p className="px-4 pt-4 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Reviews &amp; checkout
        </p>
        <div className="divide-y divide-border">
          <TriStateOptionRow
            label="Disable product reviews"
            subtext="Override the store default for this product"
            value={form.disableProductReview}
            onValueChange={(value) => onChange({ disableProductReview: value })}
          />
          <TriStateOptionRow
            label="Disable public review submissions"
            subtext="Override the store default for this product"
            value={form.disablePublicReviewSubmissions}
            onValueChange={(value) => onChange({ disablePublicReviewSubmissions: value })}
          />
          <TriStateOptionRow
            label="Require manual review approval"
            subtext="Override the store default for this product"
            value={form.requireManualApprovalForPublicReviewSubmissions}
            onValueChange={(value) =>
              onChange({ requireManualApprovalForPublicReviewSubmissions: value })
            }
          />
          <TriStateOptionRow
            label="Enable WhatsApp Enquiry"
            subtext="Override the store default for this product"
            value={form.whatsappEnquiryEnabled}
            onValueChange={handleWhatsappEnquiryEnabledChange}
          />
          <TriStateOptionRow
            label="Cart"
            subtext="Override the store default cart setting for this product"
            value={form.disableCart}
            onValueChange={handleDisableCartChange}
            optionLabels={CART_OPTION_LABELS}
          />
          <TriStateOptionRow
            label="Hide Price"
            subtext="Override the store default price visibility for this product"
            value={form.disablePrice}
            onValueChange={(value) => onChange({ disablePrice: value })}
            optionLabels={PRICE_OPTION_LABELS}
            disabled={form.disableCart !== 'true'}
            onDisabledPress={() =>
              toast.info('Hide Price is only available when cart is disabled for this product.')
            }
          />
        </div>
        <p className="px-4 pb-4 text-xs text-muted-foreground">
          Review and checkout overrides apply to this product only. Default inherits the store
          setting.
        </p>
      </div>

      <ConfirmDialog
        open={taxGateOpen}
        onOpenChange={setTaxGateOpen}
        title={`${taxLabel} Not Enabled`}
        description={`Please enable ${taxLabel} in Store Tax Settings before configuring product tax settings.`}
        confirmLabel="Go to Tax Settings"
        onConfirm={() => {
          setTaxGateOpen(false)
          navigate(siteSettingsPath(slug, 'tax-gst'))
        }}
      />
    </div>
  )
}

import { useState, type Dispatch, type SetStateAction } from 'react'
import {
  discountPercentOff,
  firstNewProductFieldErrorId,
  type NewProductFieldErrors,
  type NewProductFormState,
} from '@/features/sites/lib/new-product-form'

export type ProductFormState<T extends NewProductFormState> = {
  form: T
  setForm: Dispatch<SetStateAction<T>>
  fieldErrors: NewProductFieldErrors
  setFieldErrors: Dispatch<SetStateAction<NewProductFieldErrors>>
  variantsOpen: boolean
  setVariantsOpen: Dispatch<SetStateAction<boolean>>
  shippingOpen: boolean
  setShippingOpen: Dispatch<SetStateAction<boolean>>
  advancedOpen: boolean
  setAdvancedOpen: Dispatch<SetStateAction<boolean>>
  patchForm: (patch: Partial<T>) => void
  scrollToFirstError: (errors: NewProductFieldErrors) => void
  offPercent: number | null
  optionCount: number
  weightSummary: string
  advancedSummary: string
}

type UseProductFormStateOptions = {
  initialVariantsOpen?: boolean
  initialShippingOpen?: boolean
}

const buildAdvancedSummary = (
  form: NewProductFormState,
  currencySymbol: string,
): string => {
  const parts: string[] = []
  if (form.isCustomisable) parts.push('Customisation')
  if (form.useProductTaxSettings) {
    const taxParts: string[] = []
    if (form.gstRate.trim()) taxParts.push(`${form.gstRate}% GST`)
    const hsnCode = form.hsnSacCode.trim()
    if (hsnCode) taxParts.push(`HSN ${hsnCode}`)
    parts.push(taxParts.length > 0 ? taxParts.join(' · ') : 'Custom tax settings')
  }
  if (form.handlingFeeEnabled) {
    const feeLabel = form.handlingFeeAmount.trim()
      ? `Handling fee ${currencySymbol}${form.handlingFeeAmount}`
      : 'Handling fee'
    parts.push(
      form.handlingFeeType === 'per_qty' ? `${feeLabel} / qty` : feeLabel,
    )
  }
  if (!form.isDigital && form.useProductWarranty) parts.push('Warranty')
  if (!form.isDigital && form.useProductReturnPolicy) parts.push('Returns')
  const badgeParts: string[] = []
  if (form.isNew) badgeParts.push('New')
  if (form.isOnSale) badgeParts.push('On sale')
  if (badgeParts.length > 0) parts.push(badgeParts.join(' · '))
  return parts.length > 0 ? parts.join(' · ') : 'Tax, badges, and checkout overrides'
}

/** Shared form state for create/edit — patchForm, validation scroll, collapsible summaries. */
export function useProductFormState<T extends NewProductFormState>(
  initial: T,
  currencySymbol: string,
  options?: UseProductFormStateOptions,
): ProductFormState<T> {
  const [form, setForm] = useState(initial)
  const [fieldErrors, setFieldErrors] = useState<NewProductFieldErrors>({})
  const [variantsOpen, setVariantsOpen] = useState(options?.initialVariantsOpen ?? false)
  const [shippingOpen, setShippingOpen] = useState(options?.initialShippingOpen ?? false)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  const patchForm = (patch: Partial<T>) => {
    if (patch.hasProductOptions === true) setVariantsOpen(true)
    if (patch.weight !== undefined) {
      const w = Number.parseFloat(patch.weight)
      if (patch.weight.trim() && !Number.isNaN(w) && w > 0) setShippingOpen(true)
    }

    setForm((prev) => ({ ...prev, ...patch }))

    setFieldErrors((prev) => {
      if (Object.keys(prev).length === 0) return prev
      const next = { ...prev }
      if (patch.productName !== undefined) delete next.productName
      if (patch.price !== undefined) delete next.price
      if (patch.minPurchaseQty !== undefined || patch.minPurchaseQtyEnabled !== undefined) {
        delete next.minPurchaseQty
      }
      if (
        patch.hasProductOptions !== undefined ||
        patch.productOptions !== undefined ||
        patch.productOptionTitle !== undefined
      ) {
        delete next.productOptions
      }
      return Object.keys(next).length === Object.keys(prev).length ? prev : next
    })
  }

  const scrollToFirstError = (errors: NewProductFieldErrors) => {
    const id = firstNewProductFieldErrorId(errors)
    if (!id) return
    requestAnimationFrame(() => {
      const el = document.getElementById(id)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.focus()
    })
  }

  const weightValue = Number.parseFloat(form.weight)

  return {
    form,
    setForm,
    fieldErrors,
    setFieldErrors,
    variantsOpen,
    setVariantsOpen,
    shippingOpen,
    setShippingOpen,
    advancedOpen,
    setAdvancedOpen,
    patchForm,
    scrollToFirstError,
    offPercent: form.showOriginalPrice
      ? discountPercentOff(form.price, form.originalPrice)
      : null,
    optionCount: form.hasProductOptions
      ? form.productOptions.filter((option) => option.title.trim()).length
      : 0,
    weightSummary:
      form.weight.trim() && !Number.isNaN(weightValue) && weightValue > 0
        ? `${form.weight} ${form.weightUnit}`
        : 'Not set',
    advancedSummary: buildAdvancedSummary(form, currencySymbol),
  }
}

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckIcon,
  IndianRupeeIcon,
  PackageIcon,
  XCircleIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteProductsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard'
import { useCreateProduct } from '../../../hooks/useProducts'
import { CollapsibleSettingsCard } from '../../settings/CollapsibleSettingsCard'
import { SettingsCard } from '../../settings/SettingsCard'
import {
  createEmptyNewProductForm,
  isFormDirty,
  newProductFormToCreatePayload,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
  validateNewProductForm,
} from '@/features/sites/lib/new-product-form'
import { ProductWarrantySettings } from '../edit-product/ProductWarrantySettings'
import { ProductAdvancedSettings } from './ProductAdvancedSettings'
import { ProductFeaturesField } from './ProductFeaturesField'
import { ProductFormStickyFooter } from './ProductFormStickyFooter'
import { ProductImagesField } from './ProductImagesField'
import { ProductOptionsField } from './ProductOptionsField'
import { ProductSpecificationsField } from './ProductSpecificationsField'
import { useProductFormState } from './useProductFormState'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type NewProductFormProps = {
  siteId: string
  slug: string
  siteName: string
  onCancel: () => void
}

export const NewProductForm = ({
  siteId,
  slug,
  siteName,
  onCancel,
}: NewProductFormProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const navigate = useNavigate()
  usePageTitle(`New Product · ${siteName}`)
  const createMutation = useCreateProduct(siteId)
  const [baseline] = useState(() => createEmptyNewProductForm())
  const {
    form,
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
    offPercent,
    optionCount,
    weightSummary,
    advancedSummary,
  } = useProductFormState(baseline, currencySymbol)

  const isDirty = isFormDirty(form, baseline)
  const { confirmOpen, requestLeave, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)

  const handleSubmit = async () => {
    const result = validateNewProductForm(form)
    if (!result.ok) {
      setFieldErrors(result.fieldErrors)
      if (result.fieldErrors.productOptions) setVariantsOpen(true)
      toast.error(result.message)
      scrollToFirstError(result.fieldErrors)
      return
    }

    setFieldErrors({})

    try {
      const product = await createMutation.mutateAsync(
        newProductFormToCreatePayload(form)
      )
      toast.success('Product created')
      allowLeave()
      navigate(siteProductsPath(slug, product._id))
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Failed to create product'))
    }
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-4xl flex-col space-y-6 pt-4 pb-24 max-md:space-y-4 xl:max-w-5xl 2xl:max-w-7xl">
        <AppBreadcrumbs
          items={[
            { label: 'Products', href: siteProductsPath(slug) },
            { label: 'New' },
          ]}
        />
        <div className="space-y-6 max-md:space-y-4">
          <div className="min-w-0 space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-foreground md:text-2xl">
              New Product
            </h1>
            <p className="hidden text-sm text-black md:block dark:text-foreground">
              Add photos, pricing, and details for your store.
            </p>
          </div>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] xl:items-start xl:gap-8">
            <div className="mx-auto w-full max-w-xs sm:max-w-sm md:max-w-md lg:max-w-lg xl:mx-0 xl:max-w-none xl:sticky xl:top-4">
              <SettingsCard title="Photos" divided={false}>
                <ProductImagesField
                  siteId={siteId}
                  media={form.media}
                  onChange={(media) => patchForm({ media })}
                />
              </SettingsCard>
            </div>

            <div className="min-w-0 space-y-6">
              <SettingsCard title="Basics" divided={false}>
                <div className="space-y-4 px-4 py-4">
                  <Field data-invalid={Boolean(fieldErrors.productName)}>
                    <FieldLabel htmlFor="product-name">
                      Product Name *
                    </FieldLabel>
                    <Input
                      id="product-name"
                      value={form.productName}
                      onChange={(e) =>
                        patchForm({ productName: e.target.value })
                      }
                      placeholder="Enter product name"
                      autoComplete="off"
                      aria-invalid={Boolean(fieldErrors.productName)}
                    />
                    {fieldErrors.productName ? (
                      <FieldError>{fieldErrors.productName}</FieldError>
                    ) : null}
                  </Field>

                  <Field data-invalid={Boolean(fieldErrors.price)}>
                    <FieldLabel htmlFor="product-price">Price *</FieldLabel>
                    <div className="flex items-center gap-1.5 rounded-lg border border-input px-3 dark:bg-input/30 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40">
                      <span className="shrink-0 text-sm text-muted-foreground">
                        {currencySymbol}
                      </span>
                      <Input
                        id="product-price"
                        inputMode="decimal"
                        className="border-0 bg-transparent px-0 font-inter tabular-nums focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
                        value={form.price}
                        onChange={(e) =>
                          patchForm({
                            price: sanitizeDecimalInput(e.target.value),
                          })
                        }
                        placeholder="0.00"
                        aria-invalid={Boolean(fieldErrors.price)}
                      />
                    </div>
                    {fieldErrors.price ? (
                      <FieldError>{fieldErrors.price}</FieldError>
                    ) : null}
                    {!form.showOriginalPrice ? (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="mt-2 h-auto w-fit justify-start gap-1 px-0 text-action"
                        onClick={() => patchForm({ showOriginalPrice: true })}
                      >
                        <IndianRupeeIcon
                          className="size-3.5"
                          aria-hidden="true"
                        />
                        Add Original Price
                      </Button>
                    ) : (
                      <div className="mt-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <FieldLabel htmlFor="original-price" className="mb-0">
                            Original Price
                          </FieldLabel>
                          {offPercent != null ? (
                            <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 font-inter text-[11px] font-semibold tabular-nums text-emerald-700">
                              {offPercent}% OFF
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg border border-input px-3 dark:bg-input/30">
                          <span className="shrink-0 text-sm text-muted-foreground">
                            {currencySymbol}
                          </span>
                          <Input
                            id="original-price"
                            inputMode="decimal"
                            className="border-0 bg-transparent px-0 font-inter tabular-nums focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
                            value={form.originalPrice}
                            onChange={(e) =>
                              patchForm({
                                originalPrice: sanitizeDecimalInput(
                                  e.target.value
                                ),
                              })
                            }
                            placeholder="0.00"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          onClick={() =>
                            patchForm({
                              showOriginalPrice: false,
                              originalPrice: '',
                            })
                          }
                        >
                          <XCircleIcon
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          Remove original price
                        </Button>
                      </div>
                    )}
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="product-brand">
                      Brand (Optional)
                    </FieldLabel>
                    <Input
                      id="product-brand"
                      value={form.brand}
                      onChange={(e) => patchForm({ brand: e.target.value })}
                      placeholder="Enter brand name"
                      autoComplete="off"
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="product-sku">
                      Product Code / SKU (Optional)
                    </FieldLabel>
                    <Input
                      id="product-sku"
                      value={form.productCode}
                      onChange={(e) =>
                        patchForm({ productCode: e.target.value })
                      }
                      placeholder="Enter product code"
                      autoComplete="off"
                    />
                  </Field>
                </div>
              </SettingsCard>

              <SettingsCard divided={false}>
                <div className="space-y-4 px-4 py-4">
                  <Field>
                    <FieldLabel htmlFor="product-description">
                      Description
                    </FieldLabel>
                    <Textarea
                      id="product-description"
                      value={form.description}
                      onChange={(e) =>
                        patchForm({ description: e.target.value })
                      }
                      placeholder="Describe your product — materials, care instructions, what's included…"
                      rows={5}
                      className="text-sm"
                    />
                  </Field>
                </div>
              </SettingsCard>

              <SettingsCard divided={false}>
                <ProductFeaturesField
                  value={form.features}
                  onChange={(features) => patchForm({ features })}
                />
                <ProductSpecificationsField
                  value={form.specifications}
                  onChange={(specifications) => patchForm({ specifications })}
                />
              </SettingsCard>

              <SettingsCard title="Inventory & Product type" divided={false}>
                <div className="space-y-4 px-4 py-4">
                  {!form.isDigital ? (
                    <>
                      <Field>
                        <FieldLabel htmlFor="product-stock">Stock</FieldLabel>
                        <div className="relative">
                          <PackageIcon
                            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <Input
                            id="product-stock"
                            inputMode="numeric"
                            className="pl-9 font-inter tabular-nums"
                            value={form.stock}
                            onChange={(e) =>
                              patchForm({
                                stock: sanitizeIntegerInput(e.target.value),
                              })
                            }
                            placeholder="Enter product stock"
                          />
                        </div>
                      </Field>

                      <div className="space-y-2">
                        <Label
                          htmlFor="min-qty-enabled"
                          className="w-fit cursor-pointer gap-2.5 transition-opacity hover:opacity-80"
                        >
                          <Checkbox
                            id="min-qty-enabled"
                            checked={form.minPurchaseQtyEnabled}
                            onCheckedChange={(checked) =>
                              patchForm({
                                minPurchaseQtyEnabled: checked === true,
                              })
                            }
                          />
                          <span className="text-sm font-medium text-foreground">
                            Enable minimum purchase qty
                          </span>
                        </Label>
                        {form.minPurchaseQtyEnabled ? (
                          <div className="space-y-1.5 pl-7">
                            {form.hasProductOptions ? (
                              <p className="text-xs text-muted-foreground">
                                Applies to all product options.
                              </p>
                            ) : null}
                            <Field
                              data-invalid={Boolean(fieldErrors.minPurchaseQty)}
                            >
                              <Input
                                id="min-purchase-qty"
                                inputMode="numeric"
                                className="font-inter tabular-nums"
                                value={form.minPurchaseQty}
                                onChange={(e) =>
                                  patchForm({
                                    minPurchaseQty: sanitizeIntegerInput(
                                      e.target.value
                                    ),
                                  })
                                }
                                placeholder="Enter minimum quantity"
                                aria-invalid={Boolean(
                                  fieldErrors.minPurchaseQty
                                )}
                              />
                              {fieldErrors.minPurchaseQty ? (
                                <FieldError>
                                  {fieldErrors.minPurchaseQty}
                                </FieldError>
                              ) : null}
                            </Field>
                          </div>
                        ) : null}
                      </div>
                    </>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => patchForm({ isDigital: !form.isDigital })}
                    className={cn(
                      'flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors',
                      form.isDigital
                        ? 'border-action/40 bg-action/5'
                        : 'border-border hover:bg-muted/30'
                    )}
                    aria-pressed={form.isDigital}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border',
                        form.isDigital
                          ? 'border-action bg-action text-white'
                          : 'border-border bg-background'
                      )}
                    >
                      {form.isDigital ? (
                        <CheckIcon className="size-3.5" aria-hidden="true" />
                      ) : null}
                    </span>
                    <span className="min-w-0 space-y-1">
                      <span className="block text-sm font-medium text-foreground">
                        This is a Digital product
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Customers receive download links after purchase. No
                        shipping required.
                      </span>
                      {form.isDigital ? (
                        <span className="block text-xs text-action">
                          Add download links from the product page after you
                          save.
                        </span>
                      ) : null}
                    </span>
                  </button>
                </div>
              </SettingsCard>

              {!form.isDigital ? (
                <CollapsibleSettingsCard
                  title="Product Options"
                  summary={
                    form.hasProductOptions && optionCount > 0
                      ? `${optionCount} option(s) added`
                      : 'No options added'
                  }
                  open={variantsOpen}
                  onOpenChange={setVariantsOpen}
                >
                  <ProductOptionsField
                    siteId={siteId}
                    stock={form.stock}
                    hasProductOptions={form.hasProductOptions}
                    productOptionTitle={form.productOptionTitle}
                    productOptions={form.productOptions}
                    error={fieldErrors.productOptions}
                    onChange={patchForm}
                  />
                </CollapsibleSettingsCard>
              ) : null}

              {!form.isDigital ? (
                <CollapsibleSettingsCard
                  title="Shipping"
                  summary={weightSummary}
                  open={shippingOpen}
                  onOpenChange={setShippingOpen}
                >
                  <div className="space-y-4 px-4 py-4">
                    <Field>
                      <FieldLabel htmlFor="product-weight">Weight</FieldLabel>
                      <FieldDescription className="text-xs">
                        Used for shipping calculations.
                      </FieldDescription>
                      <div className="flex gap-2">
                        <Input
                          id="product-weight"
                          inputMode="decimal"
                          value={form.weight}
                          onChange={(e) =>
                            patchForm({
                              weight: sanitizeDecimalInput(e.target.value),
                            })
                          }
                          placeholder="0"
                          autoComplete="off"
                          className="min-w-0 flex-1 font-inter tabular-nums"
                        />
                        <Select
                          value={form.weightUnit}
                          onValueChange={(value) =>
                            patchForm({ weightUnit: value as 'kg' | 'gm' })
                          }
                        >
                          <SelectTrigger
                            className="h-10 w-24 shrink-0 data-[size=default]:h-10"
                            aria-label="Weight unit"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="kg">kg</SelectItem>
                            <SelectItem value="gm">gm</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </Field>
                  </div>
                </CollapsibleSettingsCard>
              ) : null}

              <CollapsibleSettingsCard
                title="Advanced"
                summary={advancedSummary}
                open={advancedOpen}
                onOpenChange={setAdvancedOpen}
              >
                <ProductAdvancedSettings form={form} onChange={patchForm} />
                {!form.isDigital ? (
                  <ProductWarrantySettings form={form} onChange={patchForm} />
                ) : null}
              </CollapsibleSettingsCard>
            </div>
          </div>
        </div>
      </div>

      <ProductFormStickyFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => requestLeave(onCancel)}
          disabled={createMutation.isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => void handleSubmit()}
          loading={createMutation.isPending}
        >
          Publish Product
        </Button>
      </ProductFormStickyFooter>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) cancelLeave()
        }}
        title="Discard changes?"
        description="You have unsaved changes. If you leave now, they will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={confirmLeave}
      />
    </>
  )
}

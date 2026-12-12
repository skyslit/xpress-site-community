import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  DownloadIcon,
  IndianRupeeIcon,
  LayersIcon,
  PackageIcon,
  TagsIcon,
  XCircleIcon,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  siteProductComboOffersPath,
  siteProductDetailPath,
  siteProductsPath,
  siteProductVariantsPath,
  siteUnpublishedProductsPath,
} from '@/app/router/paths'
import { listStoreOffersForProduct } from '@/features/sites/api/store-offers.api'
import { queryKeys } from '@/lib/query/keys'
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
import { useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard'
import { productDraftStorage } from '../../../lib/product-draft-storage'
import {
  useProductLinkedOptions,
  useSaveProductDigitalAssets,
  useUpdateProduct,
} from '../../../hooks/useProducts'
import { getVariantAxisLabel } from '../../../lib/linked-variants'
import { CollapsibleSettingsCard } from '../../settings/CollapsibleSettingsCard'
import { SettingsCard } from '../../settings/SettingsCard'
import {
  digitalLinksToSavePayload,
  productEditFormToUpdatePayload,
  slugifyProductName,
  type ProductEditFormState,
} from '../../../lib/product-edit-form'
import {
  isFormDirty,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
  validateNewProductForm,
} from '@/features/sites/lib/new-product-form'
import { ProductAdvancedSettings } from '../product-form/ProductAdvancedSettings'
import { ProductFeaturesField } from '../product-form/ProductFeaturesField'
import { ProductFormStickyFooter } from '../product-form/ProductFormStickyFooter'
import { ProductImagesField } from '../product-form/ProductImagesField'
import { ProductOptionsField } from '../product-form/ProductOptionsField'
import { ProductSpecificationsField } from '../product-form/ProductSpecificationsField'
import { useProductFormState } from '../product-form/useProductFormState'
import { ProductDigitalLinksField } from './ProductDigitalLinksField'
import { ProductEditActionsMenu } from './ProductEditActionsMenu'
import { ProductSizeChartField } from './ProductSizeChartField'
import { ProductWarrantySettings } from './ProductWarrantySettings'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type EditProductFormProps = {
  siteId: string
  slug: string
  siteName: string
  productName: string
  productSlug?: string
  initialForm: ProductEditFormState
  isUnpublished?: boolean
  onCancel: () => void
}

export const EditProductForm = ({
  siteId,
  slug,
  siteName,
  productName,
  productSlug,
  initialForm,
  isUnpublished = false,
  onCancel,
}: EditProductFormProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const navigate = useNavigate()
  usePageTitle(`Edit Product · ${siteName}`)
  const updateMutation = useUpdateProduct(siteId)
  const saveDigitalAssetsMutation = useSaveProductDigitalAssets(siteId)
  const [baseline] = useState(initialForm)
  const { data: linkedOptions } = useProductLinkedOptions(
    siteId,
    initialForm.productId,
    !isUnpublished
  )
  const comboOffersQuery = useQuery({
    queryKey: queryKeys.storeOffers.forProduct(siteId, initialForm.productId),
    queryFn: () => listStoreOffersForProduct(siteId, initialForm.productId),
    enabled: Boolean(siteId && initialForm.productId && !isUnpublished),
  })
  const comboOffersCount = comboOffersQuery.data?.length ?? 0
  const linkedDocument = linkedOptions?.document
  const linkedVariantOptions = linkedDocument?.options ?? []
  const linkedMappingCount = linkedDocument?.mappings?.length ?? 0
  const hasLinkedVariants = linkedVariantOptions.length > 0

  const initialWeight = Number.parseFloat(initialForm.weight)
  const {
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
    offPercent,
    optionCount,
    weightSummary,
    advancedSummary,
  } = useProductFormState(initialForm, currencySymbol, {
    initialVariantsOpen:
      initialForm.hasProductOptions && initialForm.productOptions.length > 0,
    initialShippingOpen:
      initialForm.weight.trim() !== '' &&
      !Number.isNaN(initialWeight) &&
      initialWeight > 0,
  })

  const { saveDraft, clearDraft } = productDraftStorage(initialForm.productId)

  useEffect(() => {
    const draft = productDraftStorage(initialForm.productId).loadDraft()
    if (draft) setForm(draft)
  }, [initialForm.productId, setForm])

  const isDirty = isFormDirty(form, baseline)
  const { confirmOpen, requestLeave, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)
  const [slugSyncOpen, setSlugSyncOpen] = useState(false)

  const openManageVariants = () => {
    if (isDirty) saveDraft(form)
    allowLeave()
    navigate(siteProductVariantsPath(slug, form.productId))
  }

  const openManageComboOffers = () => {
    if (isDirty) saveDraft(form)
    allowLeave()
    navigate(siteProductComboOffersPath(slug, form.productId))
  }

  const proposedSlug = slugifyProductName(form.productName)
  const currentSlug = (productSlug ?? '').trim()
  const shouldConfirmSlugSync =
    form.productName.trim() !== baseline.productName.trim() &&
    Boolean(proposedSlug) &&
    Boolean(currentSlug) &&
    proposedSlug !== currentSlug

  const saveProduct = async (options?: {
    syncSlugFromName?: boolean
  }): Promise<boolean> => {
    const result = validateNewProductForm(form)
    if (!result.ok) {
      setFieldErrors(result.fieldErrors)
      if (result.fieldErrors.productOptions) setVariantsOpen(true)
      toast.error(result.message)
      scrollToFirstError(result.fieldErrors)
      return false
    }

    setFieldErrors({})

    try {
      await updateMutation.mutateAsync(
        productEditFormToUpdatePayload(form, {
          unpublished: isUnpublished,
          syncSlugFromName: options?.syncSlugFromName,
        })
      )

      if (
        form.isDigital &&
        isFormDirty(form.digitalLinks, baseline.digitalLinks)
      ) {
        await saveDigitalAssetsMutation.mutateAsync({
          productId: form.productId,
          links: digitalLinksToSavePayload(form.digitalLinks),
        })
      }

      clearDraft()
      allowLeave()
      toast.success('Product updated')
      navigate(siteProductDetailPath(slug, form.productId, isUnpublished))
      return true
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not save changes'))
      return false
    }
  }

  const handleSubmit = async () => {
    if (shouldConfirmSlugSync) {
      setSlugSyncOpen(true)
      return
    }
    await saveProduct()
  }

  const handleSlugSyncConfirm = async (syncSlugFromName: boolean) => {
    // On success saveProduct navigates away (dialog unmounts). On failure keep it open.
    await saveProduct({ syncSlugFromName })
  }

  const isSaving =
    updateMutation.isPending || saveDigitalAssetsMutation.isPending

  return (
    <>
      <div className="mx-auto flex w-full max-w-4xl flex-col space-y-6 pt-4 pb-24 max-md:space-y-4 xl:max-w-5xl 2xl:max-w-7xl">
        <AppBreadcrumbs
          items={[
            {
              label: 'Products',
              href: isUnpublished
                ? siteUnpublishedProductsPath(slug)
                : siteProductsPath(slug),
            },
            {
              label: productName,
              href: siteProductDetailPath(
                slug,
                form.productId,
                isUnpublished
              ),
            },
            { label: 'Edit' },
          ]}
        />
        <div className="space-y-6 max-md:space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="text-lg font-semibold tracking-tight text-foreground md:text-2xl">
                Edit Product
              </h1>
              <p className="hidden text-sm text-black md:block dark:text-foreground">
                Update photos, pricing, and details for your store.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <ProductEditActionsMenu
                siteId={siteId}
                slug={slug}
                productId={form.productId}
                productName={form.productName}
                productSlug={productSlug}
                isUnpublished={isUnpublished}
                allowLeave={allowLeave}
              />
            </div>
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
                    <FieldLabel htmlFor="product-name">Product Name</FieldLabel>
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
                    <FieldLabel htmlFor="product-price">Price</FieldLabel>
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
                      {form.hasProductOptions ? (
                        <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                          <PackageIcon
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <p className="text-sm text-muted-foreground">
                            For product with multiple options, stock is managed
                            from the Product Options page
                          </p>
                        </div>
                      ) : (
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
                      )}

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
                            Enable Minimum Purchase Quantity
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
                  ) : (
                    <div className="flex items-start gap-3 rounded-xl border border-action/40 bg-action/5 px-4 py-3.5">
                      <DownloadIcon
                        className="mt-0.5 size-5 shrink-0 text-action"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-medium text-foreground">
                          Digital product
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Customers receive download links after purchase.
                          Product type cannot be changed.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </SettingsCard>

              {form.isDigital ? (
                <SettingsCard title="Digital downloads" divided={false}>
                  <ProductDigitalLinksField
                    links={form.digitalLinks}
                    onChange={(digitalLinks) => patchForm({ digitalLinks })}
                  />
                </SettingsCard>
              ) : null}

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
                  {form.hasProductOptions ? (
                    <ProductSizeChartField
                      siteId={siteId}
                      imageId={form.productSizeChartImageId}
                      onChange={(productSizeChartImageId) =>
                        patchForm({ productSizeChartImageId })
                      }
                    />
                  ) : null}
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

              {!isUnpublished ? (
                <SettingsCard title="Product Variants" divided={false}>
                  {hasLinkedVariants ? (
                    <div className="hidden space-y-3 px-4 py-4 lg:block">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                          {linkedVariantOptions.map((option) => {
                            const title = getVariantAxisLabel(option)
                            return (
                              <span
                                key={option.optionId ?? title}
                                className="rounded-full border border-[#E8E8E8] bg-white px-3 py-1 font-plex text-sm font-medium text-black dark:border-border dark:bg-card dark:text-foreground"
                              >
                                {title}
                              </span>
                            )
                          })}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shrink-0"
                          onClick={openManageVariants}
                        >
                          Manage variants
                        </Button>
                      </div>
                      <p className="font-plex text-sm font-medium text-[#666666]">
                        {linkedMappingCount} Variant Combination
                        {linkedMappingCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  ) : null}
                  <div
                    className={
                      hasLinkedVariants
                        ? 'flex flex-col items-center gap-3 px-4 py-6 text-center lg:hidden'
                        : 'flex flex-col items-center gap-3 px-4 py-6 text-center'
                    }
                  >
                    <LayersIcon
                      className="size-8 text-muted-foreground/50"
                      aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">
                      Link similar products of different colour, storage, etc.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={openManageVariants}
                    >
                      Manage variants
                    </Button>
                  </div>
                </SettingsCard>
              ) : null}

              {!isUnpublished ? (
                <SettingsCard title="Combo offers" divided={false}>
                  <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
                    <TagsIcon
                      className="size-8 text-muted-foreground/50"
                      aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">
                      {comboOffersQuery.isPending
                        ? 'Loading offers…'
                        : comboOffersCount === 0
                          ? 'No active combo offers include this product.'
                          : `${comboOffersCount} active ${comboOffersCount === 1 ? 'offer' : 'offers'}`}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={openManageComboOffers}
                    >
                      Manage combo offers
                    </Button>
                  </div>
                </SettingsCard>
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
          disabled={isSaving}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => void handleSubmit()}
          loading={isSaving}
          disabled={!isDirty}
        >
          Save Changes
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
        onConfirm={() => {
          clearDraft()
          confirmLeave()
        }}
      />

      <ConfirmDialog
        open={slugSyncOpen}
        onOpenChange={setSlugSyncOpen}
        title="Update product URL?"
        description={`Changing the name will update the storefront URL from “${currentSlug}” to “${proposedSlug}” (a number may be added if that slug is taken). Update URL applies the new slug; Keep current URL renames without changing the link.`}
        confirmLabel="Update URL"
        cancelLabel="Keep current URL"
        loading={isSaving}
        onConfirm={() => void handleSlugSyncConfirm(true)}
        onCancel={() => void handleSlugSyncConfirm(false)}
      />
    </>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  CheckCircle2Icon,
  CircleIcon,
  FolderIcon,
  PackageIcon,
  PlusIcon,
  SaveIcon,
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { discountCouponsListPath, siteSettingsPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { discountCouponsErrorMessage } from '@/features/sites/api/discount-coupons.messages'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useCoupon,
  useCouponCategories,
  useCouponProducts,
  useCouponProductsByIds,
  useCreateCoupon,
  useUpdateCoupon,
} from '../../hooks/useDiscountCoupons'
import { useIsInView } from '../../hooks/useIsInView'
import { CouponSelectCards } from '../../components/settings/coupons/CouponSelectCards'
import {
  CouponScopePicker,
  CouponSelectedChips,
} from '../../components/settings/coupons/CouponScopePicker'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import {
  COUPON_CODE_MAX,
  type CouponPaymentMethodId,
  type CouponPickerItem,
} from '@/features/sites/lib/discount-coupons'
import type {
  KnownPaymentMethodId,
  PaymentMethod,
} from '@/features/sites/api/payment-methods.schemas'
import {
  isKnownPaymentMethodId,
  paymentMethodDisplayName,
} from '@/features/sites/lib/payment-methods'
import { usePaymentMethods } from '../../hooks/usePaymentMethods'
import {
  couponFormSchema,
  DEFAULT_COUPON_FORM_VALUES,
  formValuesToCreatePayload,
  storeCouponToFormValues,
  type CouponFormValues,
} from '../../lib/discount-coupons.schema'
import { cn } from '@/lib/utils'

const sectionClass = 'space-y-5 px-4 py-4'
const dividerClass = 'border-t border-dashed border-border'
const saveButtonClassName =
  'bg-black font-semibold text-white hover:bg-black hover:text-white hover:opacity-90'

function mergePickerItems(...lists: CouponPickerItem[][]): CouponPickerItem[] {
  const map = new Map<string, CouponPickerItem>()
  for (const list of lists) {
    for (const item of list) {
      if (!map.has(item._id)) map.set(item._id, item)
    }
  }
  return [...map.values()]
}

const CouponFormSection = () => {
  const { site, currencySymbol } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '', couponId } = useParams<{
    slug: string
    couponId?: string
  }>()
  const isEdit = Boolean(couponId)
  const siteId = site.siteId

  const [pickerOpen, setPickerOpen] = useState<
    'categories' | 'products' | null
  >(null)

  const {
    data: coupon,
    isPending: couponPending,
    isError: couponError,
    error: couponErr,
    refetch: refetchCoupon,
  } = useCoupon(siteId, isEdit ? couponId : undefined)

  const createCouponMutation = useCreateCoupon(siteId)
  const updateCouponMutation = useUpdateCoupon(siteId)

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<CouponFormValues>({
    resolver: zodResolver(couponFormSchema),
    defaultValues: DEFAULT_COUPON_FORM_VALUES,
    mode: 'onSubmit',
  })

  const [
    code,
    discountType,
    hasMinOrder,
    hasExpiry,
    usageType,
    productScope,
    categoryIds,
    productIds,
    limitPaymentMethods,
  ] = useWatch({
    control,
    name: [
      'code',
      'discountType',
      'hasMinOrder',
      'hasExpiry',
      'usageType',
      'productScope',
      'categoryIds',
      'productIds',
      'limitPaymentMethods',
    ],
  })

  const { data: paymentMethods = [] } = usePaymentMethods(siteId)
  const activePaymentMethods = useMemo(
    () =>
      paymentMethods.filter(
        (m): m is PaymentMethod & { id: KnownPaymentMethodId } =>
          m.isEnabled && m.isConnected && isKnownPaymentMethodId(m.id),
      ),
    [paymentMethods],
  )
  const canLimitPaymentMethods = activePaymentMethods.length >= 2

  const needsCategories =
    productScope === 'categories' || pickerOpen === 'categories'
  const needsProducts = productScope === 'custom' || pickerOpen === 'products'

  const { data: catalogCategories = [], isFetching: categoriesFetching } =
    useCouponCategories(siteId, needsCategories)

  const { data: catalogProducts = [], isFetching: productsFetching } =
    useCouponProducts(siteId, needsProducts)

  const { data: productsByIds = [] } = useCouponProductsByIds(
    siteId,
    productIds,
    productScope === 'custom',
  )

  usePageTitle(
    isEdit
      ? `${(code ?? '').trim() || coupon?.code || 'Coupon'} · ${site.name}`
      : `New Coupon · ${site.name}`,
  )

  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const { confirmOpen, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)

  useEffect(() => {
    if (!isEdit || !coupon) return
    reset(storeCouponToFormValues(coupon))
  }, [coupon, isEdit, reset])

  const categories = catalogCategories
  const products = mergePickerItems(catalogProducts, productsByIds)
  const selectedCategories = categories.filter((c) =>
    (categoryIds ?? []).includes(c._id),
  )
  const selectedProducts = products.filter((p) =>
    (productIds ?? []).includes(p._id),
  )

  const onSubmit = async (values: CouponFormValues) => {
    try {
      const payload = formValuesToCreatePayload(values)
      if (isEdit && couponId) {
        await updateCouponMutation.mutateAsync({ couponId, payload })
        toast.success('Coupon updated')
        reset(values)
        allowLeave()
        navigate(siteSettingsPath(slug, `discount-coupons/${couponId}`))
        return
      }
      await createCouponMutation.mutateAsync(payload)
      toast.success('Coupon created')
      reset(values)
      allowLeave()
      navigate(discountCouponsListPath(slug))
    } catch (error) {
      toast.error(
        discountCouponsErrorMessage(
          error,
          isEdit ? 'Could not save changes' : 'Could not create coupon',
        ),
      )
    }
  }

  if (isEdit && couponPending) {
    return <ScreenLoader label="Loading coupon" />
  }

  if (isEdit && (couponError || !coupon)) {
    return (
      <ErrorState
        title="Couldn't load coupon"
        description={discountCouponsErrorMessage(
          couponErr,
          'This coupon may have been removed.',
        )}
        onRetry={() => void refetchCoupon()}
      />
    )
  }

  const title = isEdit
    ? (code ?? '').trim() || coupon?.code || 'Coupon'
    : 'New Coupon'
  const saveLabel = isEdit ? 'Save Changes' : 'Create Coupon'
  const saveDisabled = !isDirty || isSubmitting
  const submitForm = () => {
    void handleSubmit(onSubmit)()
  }
  const pickerLoading =
    (pickerOpen === 'categories' &&
      categoriesFetching &&
      categories.length === 0) ||
    (pickerOpen === 'products' && productsFetching && products.length === 0)

  return (
    <>
      <div className="page-muted">
        <div className="page-width mb-[100px] flex flex-col space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
          <AppBreadcrumbs
            items={[
              { label: 'Settings', href: siteSettingsPath(slug) },
              {
                label: 'Discount Coupons',
                href: discountCouponsListPath(slug),
              },
              { label: title },
            ]}
          />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="truncate text-base font-semibold tracking-tight text-foreground sm:text-2xl">
                {title}
              </h1>
              <p className="text-sm text-black max-lg:hidden dark:text-foreground">
                Configure how this promo code applies at checkout.
              </p>
            </div>
            <div ref={headerSaveRef} className="inline-flex shrink-0">
              <Button
                type="button"
                className={`h-11 cursor-pointer gap-2 ${saveButtonClassName}`}
                disabled={saveDisabled}
                loading={isSubmitting}
                onClick={submitForm}
              >
                <SaveIcon className="size-4" aria-hidden="true" />
                <span className="sm:hidden">Save</span>
                <span className="hidden sm:inline">{saveLabel}</span>
              </Button>
            </div>
          </div>
          <form
            noValidate
            className="space-y-6"
            onSubmit={handleSubmit(onSubmit)}
          >
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <div className={sectionClass}>
                <Field data-invalid={Boolean(errors.code)}>
                  <div className="flex items-center justify-between gap-3">
                    <FieldLabel htmlFor="coupon-code">Coupon code</FieldLabel>
                    <span className="text-xs text-muted-foreground">
                      {(code ?? '').length}/{COUPON_CODE_MAX}
                    </span>
                  </div>
                  <Controller
                    control={control}
                    name="code"
                    render={({ field }) => (
                      <Input
                        id="coupon-code"
                        placeholder="Eg: WELCOME30"
                        maxLength={COUPON_CODE_MAX}
                        autoCapitalize="characters"
                        autoCorrect="off"
                        aria-invalid={Boolean(errors.code)}
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(e) => {
                          const next = e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, '')
                            .slice(0, COUPON_CODE_MAX)
                          field.onChange(next)
                        }}
                        ref={field.ref}
                        name={field.name}
                      />
                    )}
                  />
                  <FieldError>{errors.code?.message}</FieldError>
                </Field>

                <Field>
                  <FieldLabel>Discount type</FieldLabel>
                  <Controller
                    control={control}
                    name="discountType"
                    render={({ field }) => (
                      <CouponSelectCards
                        legend="Discount type"
                        value={field.value}
                        onChange={(next) => {
                          field.onChange(next)
                          if (next === 'percentage')
                            setValue('applyOnTotal', true, {
                              shouldDirty: true,
                            })
                        }}
                        options={[
                          { value: 'fixed', label: 'Fixed price' },
                          { value: 'percentage', label: 'Percentage' },
                        ]}
                      />
                    )}
                  />
                  <p className="text-xs text-muted-foreground">
                    Fixed price applies an exact amount. Percentage is
                    calculated from eligible cart value.
                  </p>
                </Field>

                <Field data-invalid={Boolean(errors.discountAmount)}>
                  <FieldLabel htmlFor="discount-amount">
                    {discountType === 'fixed'
                      ? `Discount amount (${currencySymbol})`
                      : 'Discount percentage (%)'}
                  </FieldLabel>
                  <Input
                    id="discount-amount"
                    placeholder={discountType === 'fixed' ? '0.00' : '0'}
                    inputMode="decimal"
                    aria-invalid={Boolean(errors.discountAmount)}
                    {...register('discountAmount', {
                      setValueAs: (v: string) => v.replace(/[^0-9.]/g, ''),
                    })}
                  />
                  <FieldError>{errors.discountAmount?.message}</FieldError>
                </Field>

                {discountType === 'fixed' ? (
                  <Field>
                    <FieldLabel>Apply fixed discount on</FieldLabel>
                    <Controller
                      control={control}
                      name="applyOnTotal"
                      render={({ field }) => (
                        <CouponSelectCards
                          legend="Apply fixed discount on"
                          value={field.value}
                          onChange={field.onChange}
                          options={[
                            { value: true, label: 'On order total' },
                            { value: false, label: 'On each product' },
                          ]}
                        />
                      )}
                    />
                  </Field>
                ) : null}
              </div>

              <div className={dividerClass} />

              <div className={sectionClass}>
                <Field
                  data-invalid={
                    Boolean(errors.hasExpiry) || Boolean(errors.hasMinOrder)
                  }
                >
                  <FieldLabel>
                    Does this coupon have a minimum order value?
                  </FieldLabel>
                  <Controller
                    control={control}
                    name="hasMinOrder"
                    render={({ field }) => (
                      <CouponSelectCards
                        legend="Minimum order value"
                        value={field.value}
                        onChange={field.onChange}
                        options={[
                          { value: true, label: 'Yes' },
                          { value: false, label: 'No' },
                        ]}
                      />
                    )}
                  />
                </Field>

                {hasMinOrder ? (
                  <Field data-invalid={Boolean(errors.minOrderValue)}>
                    <FieldLabel htmlFor="min-order">
                      Minimum value ({currencySymbol})
                    </FieldLabel>
                    <Input
                      id="min-order"
                      placeholder="0.00"
                      inputMode="decimal"
                      aria-invalid={Boolean(errors.minOrderValue)}
                      {...register('minOrderValue', {
                        setValueAs: (v: string) => v.replace(/[^0-9.]/g, ''),
                      })}
                    />
                    <FieldError>{errors.minOrderValue?.message}</FieldError>
                  </Field>
                ) : null}
              </div>

              <div className={dividerClass} />

              <div className={sectionClass}>
                <Field data-invalid={Boolean(errors.hasExpiry)}>
                  <FieldLabel>Set an expiry date?</FieldLabel>
                  <Controller
                    control={control}
                    name="hasExpiry"
                    render={({ field }) => (
                      <CouponSelectCards
                        legend="Set an expiry date"
                        value={field.value}
                        onChange={(next) => {
                          field.onChange(next)
                          if (!next) {
                            setValue('expiryDate', '', { shouldDirty: true })
                            if (usageType === 'until_expiry') {
                              setValue('usageType', 'multiple', {
                                shouldDirty: true,
                              })
                            }
                          }
                        }}
                        options={[
                          { value: true, label: 'Yes' },
                          { value: false, label: 'No' },
                        ]}
                      />
                    )}
                  />
                  <FieldError>{errors.hasExpiry?.message}</FieldError>
                </Field>

                {hasExpiry ? (
                  <Field data-invalid={Boolean(errors.expiryDate)}>
                    <FieldLabel htmlFor="expiry-date">Expiry date</FieldLabel>
                    <Input
                      id="expiry-date"
                      type="date"
                      aria-invalid={Boolean(errors.expiryDate)}
                      {...register('expiryDate')}
                    />
                    <FieldError>{errors.expiryDate?.message}</FieldError>
                  </Field>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Without an expiry date the coupon stays valid until you
                    archive it or usage limits apply.
                  </p>
                )}
              </div>

              <div className={dividerClass} />

              <div className={sectionClass}>
                <Field>
                  <FieldLabel>Usage</FieldLabel>
                  <Controller
                    control={control}
                    name="usageType"
                    render={({ field }) => (
                      <CouponSelectCards
                        legend="Usage"
                        value={field.value}
                        onChange={(next) => {
                          field.onChange(next)
                          if (next === 'until_expiry' && !hasExpiry) {
                            setValue('hasExpiry', true, {
                              shouldDirty: true,
                            })
                          }
                        }}
                        options={[
                          { value: 'single', label: 'Single usage' },
                          { value: 'multiple', label: 'Multiple usage' },
                          { value: 'until_expiry', label: 'Until expiry' },
                        ]}
                      />
                    )}
                  />
                  <p className="text-xs text-muted-foreground">
                    Single-use works once. Multiple-use allows a set number of
                    redemptions. Until expiry has no use cap.
                  </p>
                </Field>

                {usageType === 'multiple' ? (
                  <Field data-invalid={Boolean(errors.maxUses)}>
                    <FieldLabel htmlFor="max-uses">
                      No. of times this coupon can be used
                    </FieldLabel>
                    <Input
                      id="max-uses"
                      placeholder="100"
                      inputMode="numeric"
                      aria-invalid={Boolean(errors.maxUses)}
                      {...register('maxUses', {
                        setValueAs: (v: string) => v.replace(/[^0-9]/g, ''),
                      })}
                    />
                    <FieldError>{errors.maxUses?.message}</FieldError>
                  </Field>
                ) : null}
              </div>

              <div className={dividerClass} />

              <div className={sectionClass}>
                <Field
                  data-invalid={Boolean(errors.allowedPaymentMethodIds)}
                >
                  <FieldLabel>Limit payment methods?</FieldLabel>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Restrict this coupon to specific payment methods. Select at
                    least one method when enabled.
                  </p>
                  <Controller
                    control={control}
                    name="limitPaymentMethods"
                    render={({ field }) => (
                      <CouponSelectCards
                        legend="Limit payment methods"
                        value={field.value}
                        onChange={(next) => {
                          field.onChange(next)
                          if (!next) {
                            setValue('allowedPaymentMethodIds', [], {
                              shouldDirty: true,
                            })
                          }
                        }}
                        options={[
                          { value: true, label: 'Yes' },
                          { value: false, label: 'No' },
                        ]}
                      />
                    )}
                  />
                </Field>

                {limitPaymentMethods ? (
                  <Field data-invalid={Boolean(errors.allowedPaymentMethodIds)}>
                    <FieldLabel>Allowed payment methods</FieldLabel>
                    <p className="mb-2 text-xs text-muted-foreground">
                      {canLimitPaymentMethods
                        ? 'Select at least one payment method this coupon can be used with.'
                        : 'You only have one active payment method, so limits can’t be applied.'}
                    </p>
                    <Controller
                      control={control}
                      name="allowedPaymentMethodIds"
                      render={({ field }) => (
                        <div
                          role="group"
                          aria-label="Allowed payment methods"
                          className="grid gap-2"
                        >
                          {activePaymentMethods.map((method) => {
                            const selected = field.value.includes(method.id)
                            const disabled = !canLimitPaymentMethods
                            return (
                              <button
                                key={method.id}
                                type="button"
                                aria-pressed={selected}
                                disabled={disabled}
                                onClick={() => {
                                  const next: CouponPaymentMethodId[] = selected
                                    ? field.value.filter((entry) => entry !== method.id)
                                    : [...field.value, method.id]
                                  field.onChange(next)
                                }}
                                className={cn(
                                  'flex min-w-0 items-start justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
                                  selected
                                    ? 'border-action/40 bg-action/5 text-foreground'
                                    : 'border-border bg-card text-muted-foreground hover:bg-muted/40',
                                  !disabled && 'cursor-pointer',
                                )}
                              >
                                <span className="min-w-0 text-sm font-medium leading-snug text-foreground">
                                  {paymentMethodDisplayName(method)}
                                </span>
                                {selected ? (
                                  <CheckCircle2Icon
                                    className="mt-0.5 size-4.5 shrink-0 text-action"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CircleIcon
                                    className="mt-0.5 size-4.5 shrink-0 text-muted-foreground/50"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    />
                    <FieldError>
                      {errors.allowedPaymentMethodIds?.message}
                    </FieldError>
                  </Field>
                ) : null}
              </div>

              <div className={dividerClass} />

              <div className={sectionClass}>
                <Field
                  data-invalid={
                    Boolean(errors.categoryIds) || Boolean(errors.productIds)
                  }
                >
                  <FieldLabel>Applicable products</FieldLabel>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Choose which products this coupon can be used on at
                    checkout.
                  </p>
                  <Controller
                    control={control}
                    name="productScope"
                    render={({ field }) => (
                      <CouponSelectCards
                        legend="Applicable products"
                        value={field.value}
                        onChange={(next) => {
                          field.onChange(next)
                          if (next !== 'categories') {
                            setValue('categoryIds', [], {
                              shouldDirty: true,
                            })
                          }
                          if (next !== 'custom') {
                            setValue('productIds', [], { shouldDirty: true })
                          }
                        }}
                        options={[
                          {
                            value: 'all',
                            label: 'All products',
                            description: 'Works on every product in your store',
                          },
                          {
                            value: 'categories',
                            label: 'Selected categories',
                            description:
                              'Only products in the categories you pick',
                          },
                          {
                            value: 'custom',
                            label: 'Custom products',
                            description: 'Only the specific products you pick',
                          },
                        ]}
                      />
                    )}
                  />
                  <FieldError>
                    {errors.categoryIds?.message ?? errors.productIds?.message}
                  </FieldError>
                </Field>

                {productScope === 'categories' ? (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-foreground">
                      Selected categories ({selectedCategories.length})
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 w-full gap-1.5 border-dashed border-action/40 text-action hover:bg-action/5 hover:text-action"
                      onClick={() => setPickerOpen('categories')}
                    >
                      <PlusIcon className="size-4" aria-hidden="true" />
                      {selectedCategories.length > 0
                        ? 'Add or remove categories'
                        : 'Select categories'}
                    </Button>
                    {selectedCategories.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
                        <FolderIcon
                          className="size-6 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <p className="text-sm text-muted-foreground">
                          No categories yet. Add the ones this coupon should
                          cover.
                        </p>
                      </div>
                    ) : (
                      <CouponSelectedChips
                        siteId={siteId}
                        itemKind="category"
                        items={selectedCategories}
                        onRemove={(id) =>
                          setValue(
                            'categoryIds',
                            (categoryIds ?? []).filter((x) => x !== id),
                            { shouldDirty: true, shouldValidate: true },
                          )
                        }
                      />
                    )}
                  </div>
                ) : null}

                {productScope === 'custom' ? (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-foreground">
                      Selected products ({selectedProducts.length})
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 w-full gap-1.5 border-dashed border-action/40 text-action hover:bg-action/5 hover:text-action"
                      onClick={() => setPickerOpen('products')}
                    >
                      <PlusIcon className="size-4" aria-hidden="true" />
                      {selectedProducts.length > 0
                        ? 'Add or remove products'
                        : 'Select products'}
                    </Button>
                    {selectedProducts.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
                        <PackageIcon
                          className="size-6 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <p className="text-sm text-muted-foreground">
                          No products yet. Pick the items this coupon applies
                          to.
                        </p>
                      </div>
                    ) : (
                      <CouponSelectedChips
                        siteId={siteId}
                        itemKind="product"
                        items={selectedProducts}
                        onRemove={(id) =>
                          setValue(
                            'productIds',
                            (productIds ?? []).filter((x) => x !== id),
                            { shouldDirty: true, shouldValidate: true },
                          )
                        }
                      />
                    )}
                  </div>
                ) : null}

                {productScope === 'all' ? (
                  <p className="rounded-lg border border-border bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
                    Customers can use this coupon on any product in the cart.
                  </p>
                ) : null}
              </div>
            </div>
          </form>
        </div>

        <StickySaveFooter
          visible={!headerSaveInView}
          disabled={saveDisabled}
          loading={isSubmitting}
          label={saveLabel}
          buttonClassName={saveButtonClassName}
          onSave={submitForm}
        />
      </div>

      <CouponScopePicker
        open={pickerOpen === 'categories'}
        onOpenChange={(open) => {
          if (!open) setPickerOpen(null)
        }}
        title="Select categories"
        siteId={siteId}
        itemKind="category"
        items={categories}
        selectedIds={categoryIds ?? []}
        loading={pickerLoading}
        onDone={(ids) => {
          setValue('categoryIds', ids, {
            shouldDirty: true,
            shouldValidate: true,
          })
        }}
      />

      <CouponScopePicker
        open={pickerOpen === 'products'}
        onOpenChange={(open) => {
          if (!open) setPickerOpen(null)
        }}
        title="Select products"
        siteId={siteId}
        itemKind="product"
        items={products}
        selectedIds={productIds ?? []}
        loading={pickerLoading}
        onDone={(ids) => {
          setValue('productIds', ids, {
            shouldDirty: true,
            shouldValidate: true,
          })
        }}
      />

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

export default CouponFormSection

import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { Fragment, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { MinusIcon, PlusIcon, Trash2Icon, UserIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDashboardPath, siteOrderDetailPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { getOrderOrigin, getPlatformStoreUrl } from '@/features/sites/lib/site-url'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { NewOrderCustomerPickerDialog } from '../components/orders/NewOrderCustomerPickerDialog'
import { NewOrderProductPickerDialog } from '../components/orders/NewOrderProductPickerDialog'
import { invalidateCouponUsageQueries } from '../hooks/useDiscountCoupons'
import { useInAppSaleCart } from '../hooks/useInAppSaleCart'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard'
import {
  formatAppliedCouponMessage,
  formatCouponDetail,
  getCartOrderSummary,
  getPrimaryAppliedCoupon,
} from '../lib/in-app-sale/cart-order-summary'
import {
  getCartItemLineKey,
  getItemVariantLabel,
  isDigitalCartItemOutOfStock,
} from '../lib/in-app-sale/cart-helpers'
import { formatCurrency } from '../lib/store-dashboard.utils'
export const NewOrderSection = () => {
  const { site, currencySymbol } = useSiteDashboardContext()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const siteId = site.siteId
  const siteSlug = site.slug ?? ''
  const storeUrl = getPlatformStoreUrl(site)
  const orderOrigin = getOrderOrigin(site)
  const {
    cart,
    loading,
    initError,
    hasCustomer,
    isAllDigital,
    applySelectionsToCart,
    updateQuantity,
    setCustomer,
    updateDeliveryOption,
    applyCoupon,
    removeCoupon,
    setPaymentFeeDisabled,
    clearCart,
    createOrder,
  } = useInAppSaleCart(storeUrl, orderOrigin)
  const [productPickerOpen, setProductPickerOpen] = useState(false)
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false)
  const [couponCode, setCouponCode] = useState('')
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const isDirty = (cart?.items?.length ?? 0) > 0 || hasCustomer
  const { confirmOpen, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)
  usePageTitle(`New order · ${site.name}`)
  if (!storeUrl || !orderOrigin) {
    return (
      <div className="space-y-6">
        <PageHeader title="New order" description="Your store domain is not configured yet." />
      </div>
    )
  }
  if (!cart && loading) {
    return <ScreenLoader label="Preparing cart" />
  }
  if (initError && !cart) {
    return (
      <div className="space-y-6">
        <PageHeader title="New order" description={initError} />
      </div>
    )
  }
  const items = cart?.items ?? []
  const canCreate = items.length > 0 && hasCustomer && !loading
  const appliedCoupon = getPrimaryAppliedCoupon(cart)
  const appliedCouponDetail = appliedCoupon ? formatCouponDetail(appliedCoupon, currencySymbol) : ''
  const summary = cart ? getCartOrderSummary(cart, currencySymbol) : null
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)
  const handleCreateOrder = async () => {
    setCreating(true)
    try {
      const result = await createOrder()
      invalidateCouponUsageQueries(queryClient, siteId)
      toast.success(`Order ${result.orderNumber} created`)
      allowLeave()
      navigate(siteOrderDetailPath(siteSlug, result.orderId))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create order')
    } finally {
      setCreating(false)
      setConfirmCreateOpen(false)
    }
  }
  const handleClearCart = async () => {
    const result = await clearCart()
    if (result.ok) {
      toast.success('Cart cleared')
    } else {
      toast.error(result.error ?? 'Could not clear cart')
    }
    setConfirmClearOpen(false)
  }
  const handleQtyChange = async (item: (typeof items)[number], delta: number) => {
    if (delta > 0 && isDigitalCartItemOutOfStock(item)) {
      toast.error('This digital product is out of stock')
      return
    }
    const result = await updateQuantity(item.productId, item.quantity + delta, item.extras)
    if (!result.ok) toast.error(result.error ?? 'Could not update quantity')
  }
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      <AppBreadcrumbs
        items={[
          { label: 'Orders', href: siteDashboardPath(siteSlug, 'orders') },
          { label: 'New order' },
        ]}
      />
      <PageHeader
        title="New order"
        description="Create a manual order for walk-in or phone sales."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmClearOpen(true)}
            disabled={loading || items.length === 0}
          >
            Clear cart
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="dashboard-panel space-y-4 p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-foreground">Items</h2>
            <Button type="button" size="sm" onClick={() => setProductPickerOpen(true)} disabled={loading}>
              <PlusIcon aria-hidden="true" />
              Add products
            </Button>
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add products to start building this order.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {items.map((item) => {
                const lineKey = getCartItemLineKey(item)
                const variant = getItemVariantLabel(item)
                const customisation = item.extras?.customisation
                const imageUrl = item.image ? getSiteAssetUrl(siteId, item.image) : ''
                const outOfStock = isDigitalCartItemOutOfStock(item)
                return (
                  <li key={lineKey} className="flex items-center gap-3 px-3 py-3">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt=""
                        className="size-12 shrink-0 rounded-md border border-border object-cover"
                      />
                    ) : (
                      <div className="size-12 shrink-0 rounded-md border border-border bg-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{item.name}</p>
                      {variant ? (
                        <p className="text-xs text-muted-foreground">{variant}</p>
                      ) : null}
                      {customisation ? (
                        <p className="text-xs text-muted-foreground">{customisation}</p>
                      ) : null}
                      <p className="text-xs text-muted-foreground">
                        {currencySymbol}{formatCurrency(item.price)} each
                        {outOfStock ? ' · Out of stock' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        disabled={loading}
                        onClick={() => void handleQtyChange(item, -1)}
                      >
                        <MinusIcon aria-hidden="true" />
                      </Button>
                      <span className="w-8 text-center text-sm tabular-nums">{item.quantity}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        disabled={loading || outOfStock}
                        onClick={() => void handleQtyChange(item, 1)}
                      >
                        <PlusIcon aria-hidden="true" />
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={loading}
                      onClick={() => void updateQuantity(item.productId, 0, item.extras).then((result) => {
                        if (!result.ok) toast.error(result.error ?? 'Could not remove item')
                      })}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        <div className="space-y-4">
          <section className="dashboard-panel space-y-3 p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-foreground">Customer</h2>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCustomerPickerOpen(true)}
                disabled={loading}
              >
                <UserIcon aria-hidden="true" />
                {hasCustomer ? 'Change' : 'Select'}
              </Button>
            </div>
            {hasCustomer && cart?.customerAddress ? (
              <div className="text-sm">
                <p className="font-medium text-foreground">{cart.customerAddress.name}</p>
                <p className="text-muted-foreground">{cart.customerAddress.phone}</p>
                {cart.customerAddress.secondaryPhone ? (
                  <p className="text-muted-foreground">{cart.customerAddress.secondaryPhone}</p>
                ) : null}
                <p className="text-muted-foreground">{cart.customerAddress.email}</p>
                {!isAllDigital ? (
                  <p className="mt-2 text-muted-foreground">
                    {[
                      cart.customerAddress.address,
                      cart.customerAddress.city,
                      cart.customerAddress.state,
                      cart.customerAddress.pinCode,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Select a customer before creating the order.</p>
            )}
          </section>
          {!isAllDigital && hasCustomer && (cart?.deliveryOptionsWithFees?.length ?? 0) > 0 ? (
            <section className="dashboard-panel space-y-3 p-4 sm:p-6">
              <h2 className="text-sm font-medium text-foreground">Delivery</h2>
              <ul className="space-y-2">
                {cart!.deliveryOptionsWithFees!.map((option) => {
                  const selected = cart?.selectedDeliveryOptionId === option.id
                  return (
                    <li key={option.id}>
                      <button
                        type="button"
                        disabled={loading}
                        className={`w-full rounded-lg border p-3 text-left transition-colors ${
                          selected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                        }`}
                        onClick={() =>
                          void updateDeliveryOption(option.id).then((result) => {
                            if (!result.ok) toast.error(result.error ?? 'Could not update delivery')
                          })
                        }
                      >
                        <p className="text-sm font-medium text-foreground">{option.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {option.deliveryFee > 0
                            ? `${currencySymbol}${formatCurrency(option.deliveryFee)}`
                            : 'Free'}{' '}
                          · {option.expectedDeliveryDate || option.description}
                        </p>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          <section className="dashboard-panel space-y-3 p-4 sm:p-6">
            <h2 className="text-sm font-medium text-foreground">Summary</h2>
            <dl className="space-y-2 text-sm">
              {summary?.rows.map((row) => (
                <Fragment key={row.key}>
                  <div
                    className={`flex justify-between gap-4 ${
                      row.variant === 'total' ? 'border-t border-border pt-2 font-semibold' : ''
                    }`}
                  >
                    <dt
                      className={
                        row.variant === 'total' ? 'text-foreground' : 'text-muted-foreground'
                      }
                    >
                      {row.label}
                    </dt>
                    <dd
                      className={`tabular-nums ${
                        row.variant === 'discount'
                          ? 'text-green-600'
                          : row.variant === 'freeShipping'
                            ? 'text-green-600'
                            : 'text-foreground'
                      }`}
                    >
                      {row.value}
                    </dd>
                  </div>
                  {row.key === 'paymentFee' && hasCustomer ? (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">Waive payment fee</p>
                        <p className="text-xs text-muted-foreground">Applies to this cart only</p>
                      </div>
                      <Switch
                        checked={cart?.paymentFeeDisabled === true}
                        disabled={loading}
                        onCheckedChange={(checked) =>
                          void setPaymentFeeDisabled(checked).then((result) => {
                            if (!result.ok) {
                              toast.error(result.error ?? 'Could not update payment fee')
                            }
                          })
                        }
                      />
                    </div>
                  ) : null}
                </Fragment>
              ))}
            </dl>
            {summary?.paymentSplit ? (
              <div className="space-y-1 rounded-lg border border-border px-3 py-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Due now</span>
                  <span className="tabular-nums">{currencySymbol}{formatCurrency(summary.paymentSplit.amountDueNow)}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Pay on delivery</span>
                  <span className="tabular-nums">
                    {currencySymbol}{formatCurrency(summary.paymentSplit.payOnDeliveryAmount)}
                  </span>
                </div>
              </div>
            ) : null}
            {appliedCoupon ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-foreground">
                    {formatAppliedCouponMessage(cart?.coupons ?? [])}
                  </p>
                  {appliedCouponDetail ? (
                    <p className="text-xs text-muted-foreground">{appliedCouponDetail}</p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  onClick={() =>
                    void removeCoupon().then((result) => {
                      if (result.ok) toast.success('Coupon removed')
                      else toast.error(result.error ?? 'Could not remove coupon')
                    })
                  }
                >
                  Remove
                </Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Coupon code"
                  disabled={loading}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading || !couponCode.trim()}
                  onClick={() =>
                    void applyCoupon(couponCode).then((result) => {
                      if (result.ok) {
                        toast.success('Coupon applied')
                        setCouponCode('')
                      } else {
                        toast.error(result.error)
                      }
                    })
                  }
                >
                  Apply
                </Button>
              </div>
            )}
            <Button
              type="button"
              className="w-full"
              disabled={!canCreate || creating}
              onClick={() => setConfirmCreateOpen(true)}
            >
              Create order
            </Button>
          </section>
        </div>
      </div>
      <NewOrderProductPickerDialog
        open={productPickerOpen}
        onOpenChange={setProductPickerOpen}
        siteId={siteId}
        cartItems={items}
        loading={loading}
        onProceed={(selections, customPrices, findProduct) =>
          applySelectionsToCart(selections, findProduct, customPrices)
        }
      />
      <NewOrderCustomerPickerDialog
        open={customerPickerOpen}
        onOpenChange={setCustomerPickerOpen}
        siteId={siteId}
        requireAddress={!isAllDigital}
        loading={loading}
        onSelectCustomer={(customer) => {
          void setCustomer(customer).then((result) => {
            if (result.ok) toast.success('Customer selected')
            else toast.error(result.error ?? 'Could not select customer')
          })
        }}
      />
      <ConfirmDialog
        open={confirmCreateOpen}
        onOpenChange={setConfirmCreateOpen}
        title="Create this order?"
        description={`This will place an order with ${itemCount} item${itemCount === 1 ? '' : 's'} for ${currencySymbol}${formatCurrency(cart?.totalWithTax ?? cart?.total ?? 0)}.`}
        confirmLabel="Create order"
        loading={creating}
        onConfirm={() => void handleCreateOrder()}
      />
      <ConfirmDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Clear cart?"
        description={`Remove all ${itemCount} item${itemCount === 1 ? '' : 's'} from this order?`}
        confirmLabel="Clear cart"
        variant="destructive"
        loading={loading}
        onConfirm={() => void handleClearCart()}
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
    </div>
  )
}
export default NewOrderSection

import { useParams } from 'react-router-dom'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import type { Site } from '@/features/sites/api/sites.api'
import type { AbandonedCart } from '@/features/sites/api/abandoned-carts.schemas'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { siteDashboardPath } from '@/app/router/paths'
import { formatAbandonedCartAddress } from '../../lib/abandoned-carts'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { getItemLineTotal, getItemVariantLabel } from '../../lib/order-detail'
import { formatCurrency, formatOrderDate } from '../../lib/store-dashboard.utils'
import { CopyFieldButton } from '../orders/order-detail/CopyFieldButton'

type AbandonedCartDetailViewProps = {
  cart: AbandonedCart
  site: Site
}

export const AbandonedCartDetailView = ({ cart, site }: AbandonedCartDetailViewProps) => {
  const { slug: siteSlug = '' } = useParams<{ slug: string }>()
  const { currencySymbol } = useSiteDashboardContext()
  const siteId = site.siteId
  const items = cart.items
  const customer = cart.customerAddress
  const addressLine = formatAbandonedCartAddress(cart)
  const listHref = siteDashboardPath(siteSlug, 'abandoned-carts')
  const customerName = customer?.name?.trim() || 'Guest'

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      <div className="space-y-7">
        <AppBreadcrumbs
          items={[
            { label: 'Abandoned Carts', href: listHref },
            { label: customerName },
          ]}
        />

        <div className="space-y-2">
          <h2 className="font-bricolage text-xl font-semibold text-foreground max-lg:font-inter max-lg:text-lg max-lg:font-bold">
            {customerName}
          </h2>
          <p className="font-inter text-base font-medium tabular-nums text-foreground">
            {currencySymbol}{formatCurrency(cart.totalWithTax ?? 0)}
          </p>
          <p className="text-sm text-muted-foreground">
            Last activity{' '}
            {cart.updatedAt ? formatOrderDate(cart.updatedAt) : '—'}
          </p>
          {cart.createdAt ? (
            <p className="text-sm text-muted-foreground">
              Cart created {formatOrderDate(cart.createdAt)}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-lg border border-border max-lg:rounded-none max-lg:border-0">
            <div className="border-b border-border px-4 py-3 max-lg:border-0 max-lg:px-0 max-lg:pb-4 max-lg:pt-5">
              <h3 className="text-sm font-medium text-foreground max-lg:font-bricolage max-lg:text-base max-lg:font-semibold">
                <span className="max-lg:hidden">Items</span>
                <span className="hidden max-lg:inline">Cart Items ({items.length})</span>
              </h3>
            </div>
            <ul className="divide-y divide-border max-lg:divide-dashed max-lg:divide-[#C1C1C1]">
              {items.map((item, index) => {
                const imagePath = item.image
                const variant = getItemVariantLabel(item.extras)
                const customisation =
                  typeof item.extras?.customisation === 'string' ? item.extras.customisation : null
                return (
                  <li
                    key={`${String(item.productId ?? index)}-${index}`}
                    className="flex gap-3 px-4 py-3 max-lg:gap-3 max-lg:px-0 max-lg:py-5"
                  >
                    {imagePath ? (
                      <img
                        src={getSiteAssetUrl(siteId, imagePath)}
                        alt=""
                        className="size-12 rounded-md border border-border object-cover max-lg:size-[60px] max-lg:rounded-lg max-lg:border-0 max-lg:bg-[#F3F4F6]"
                      />
                    ) : (
                      <div className="size-12 rounded-md border border-border bg-muted max-lg:size-[60px] max-lg:rounded-lg max-lg:border-0 max-lg:bg-[#F3F4F6]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-foreground max-lg:font-inter">
                            {item.name ?? 'Product'}
                          </p>
                          {item.normalizedProduct?.isDigital ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                              Digital
                            </span>
                          ) : null}
                        </div>
                        <p className="font-inter text-sm font-normal tabular-nums text-foreground max-lg:font-semibold">
                          {currencySymbol}{formatCurrency(getItemLineTotal(item))}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Qty: {item.quantity ?? 0}
                      </p>
                      {variant ? (
                        <p className="text-xs text-muted-foreground">{variant}</p>
                      ) : null}
                      {customisation ? (
                        <p className="text-xs italic text-muted-foreground">
                          Customisation: {customisation}
                        </p>
                      ) : null}
                      {item.offerLabel ? (
                        <p className="text-xs font-medium text-destructive">{item.offerLabel}</p>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="space-y-2 rounded-lg border border-border p-4 text-sm max-lg:rounded-none max-lg:border-0 max-lg:px-0">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-inter tabular-nums">
                {currencySymbol}{formatCurrency(cart.subtotal ?? 0)}
              </span>
            </div>
            {cart.deliveryFee ? (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Delivery</span>
                <span className="font-inter tabular-nums">
                  {currencySymbol}{formatCurrency(cart.deliveryFee)}
                </span>
              </div>
            ) : null}
            {cart.handlingFee ? (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Handling</span>
                <span className="font-inter tabular-nums">
                  {currencySymbol}{formatCurrency(cart.handlingFee)}
                </span>
              </div>
            ) : null}
            {cart.paymentFee ? (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Payment fee</span>
                <span className="font-inter tabular-nums">
                  {currencySymbol}{formatCurrency(cart.paymentFee)}
                </span>
              </div>
            ) : null}
            {cart.discount ? (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Discount</span>
                <span className="font-inter tabular-nums text-destructive">
                  −{currencySymbol}{formatCurrency(cart.discount)}
                </span>
              </div>
            ) : null}
            {cart.totalTax ? (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Tax</span>
                <span className="font-inter tabular-nums">
                  {currencySymbol}{formatCurrency(cart.totalTax)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 border-t border-border pt-2 font-medium">
              <span>Total</span>
              <span className="font-inter tabular-nums">
                {currencySymbol}{formatCurrency(cart.totalWithTax ?? 0)}
              </span>
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="space-y-3 rounded-[13px] bg-[#F9F9F9] p-4 dark:bg-muted/40 max-lg:bg-[#F7F7F7]">
            <h3 className="text-sm font-medium text-foreground max-lg:font-bricolage max-lg:text-base max-lg:font-semibold">
              Customer Details
            </h3>
            <dl className="space-y-2 text-sm max-lg:space-y-3">
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-muted-foreground">Name</dt>
                <dd className="flex items-start justify-end gap-1 text-right text-foreground">
                  <span className="leading-5">{customerName}</span>
                  {customer?.name?.trim() ? (
                    <CopyFieldButton value={customer.name} label="customer name" />
                  ) : null}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-muted-foreground">Email</dt>
                <dd className="flex items-start justify-end gap-1 text-right text-foreground">
                  <span className="leading-5">{customer?.email?.trim() || '—'}</span>
                  {customer?.email?.trim() ? (
                    <CopyFieldButton value={customer.email} label="email" />
                  ) : null}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-muted-foreground">Phone</dt>
                <dd className="flex items-start justify-end gap-1 text-right text-foreground">
                  <span className="leading-5">{customer?.phone?.trim() || '—'}</span>
                  {customer?.phone?.trim() ? (
                    <CopyFieldButton value={customer.phone} label="phone" />
                  ) : null}
                </dd>
              </div>
              {customer?.secondaryPhone?.trim() ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-muted-foreground">Alternate phone</dt>
                  <dd className="flex items-start justify-end gap-1 text-right text-foreground">
                    <span className="leading-5">{customer.secondaryPhone}</span>
                    <CopyFieldButton value={customer.secondaryPhone} label="alternate phone" />
                  </dd>
                </div>
              ) : null}
              {addressLine ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-muted-foreground">Address</dt>
                  <dd className="text-right text-foreground">
                    <span className="leading-5">{addressLine}</span>
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}

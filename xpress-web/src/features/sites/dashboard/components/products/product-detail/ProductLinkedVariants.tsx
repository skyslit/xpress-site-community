import { useNavigate } from 'react-router-dom'
import { PackageIcon, PlusIcon } from 'lucide-react'
import { siteProductVariantsPath, siteProductsPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import type { ProductDetail } from '../../../lib/product-detail'
import { formatCurrency } from '../../../lib/store-dashboard.utils'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type ProductLinkedVariantsProps = {
  product: ProductDetail
  siteId: string
  slug: string
  isUnpublished?: boolean
  hasVariantGroup?: boolean
}

export const ProductLinkedVariants = ({
  product,
  siteId,
  slug,
  isUnpublished = false,
  hasVariantGroup = false,
}: ProductLinkedVariantsProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const navigate = useNavigate()
  const variants = product.linkedVariants ?? []

  if (isUnpublished) return null

  // Variant group exists but no products linked yet — show a minimal CTA
  if (!variants.length && hasVariantGroup) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Product Variants</p>
        <p className="text-xs text-muted-foreground">
          Variant group created. Link products to complete setup.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => navigate(siteProductVariantsPath(slug, product._id))}
        >
          <PlusIcon className="size-3.5" aria-hidden="true" />
          Manage Variants
        </Button>
      </div>
    )
  }

  // No variant group at all
  if (!variants.length) return null

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">
        {variants.length} product variant(s):
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {variants.map((variant) => {
          const imageUrl = variant.productImageId
            ? getSiteAssetUrl(siteId, variant.productImageId)
            : ''

          return (
            <button
              key={variant.productId}
              type="button"
              onClick={() => navigate(siteProductsPath(slug, variant.productId))}
              className="group flex w-28 shrink-0 cursor-pointer flex-col overflow-hidden rounded-lg border border-border bg-card text-left transition-colors hover:border-foreground/30 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="aspect-square bg-muted/40">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt=""
                    className="size-full object-cover transition-opacity group-hover:opacity-90"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center">
                    <PackageIcon className="size-6 text-muted-foreground/50" />
                  </div>
                )}
              </div>
              <div className="space-y-0.5 p-2">
                <p className="line-clamp-2 text-xs font-medium text-foreground">
                  {variant.productTitle}
                </p>
                {typeof variant.price === 'number' && (
                  <p className="text-xs text-muted-foreground">
                    {`${currencySymbol}${formatCurrency(variant.price)}`}
                  </p>
                )}
              </div>
            </button>
          )
        })}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        onClick={() => navigate(siteProductVariantsPath(slug, product._id))}
      >
        <PlusIcon className="size-3.5" aria-hidden="true" />
        Manage Variants
      </Button>
    </div>
  )
}

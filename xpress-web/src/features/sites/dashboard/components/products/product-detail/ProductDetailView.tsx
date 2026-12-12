import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  PencilIcon,
  PlusIcon,
  Share2Icon,
  StoreIcon,
  UploadIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  siteProductDetailPath,
  siteProductEditPath,
  siteProductsPath,
  siteUnpublishedProductsPath,
} from '@/app/router/paths'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import type { Site } from '@/features/sites/api/sites.api'
import { formatProductPrice } from '@/features/sites/lib/collections'
import { discountPercentOff } from '@/features/sites/lib/products'
import {
  getProductGalleryItems,
  getProductStorefrontUrl,
  shareProduct,
  type ProductDetail,
} from '../../../lib/product-detail'
import { usePublishProduct } from '../../../hooks/useProducts'
import { AddStockDialog } from './AddStockDialog'
import { ProductDigitalLinksSection } from './ProductDigitalLinksSection'
import { ProductFeaturesSpecsTabs } from './ProductFeaturesSpecsTabs'
import { ProductImageGallery } from './ProductImageGallery'
import { ProductLinkedVariants } from './ProductLinkedVariants'
import { ProductMetricsCard } from './ProductMetricsCard'
import { ProductOptionsList } from './ProductOptionsList'
import { ProductRatingStars } from './ProductRatingStars'
import { ProductReviewsSection } from './ProductReviewsSection'
import { ProductStockBadge, ProductStockSection } from './ProductStockSection'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { cn } from '@/lib/utils'
import { ResourceActivity } from '../../activity/ResourceActivity'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

const storeChipButtonClass =
  'h-10 gap-1.5 rounded-full border-border bg-card px-4 font-plex text-sm font-normal shadow-none hover:bg-muted data-[size=sm]:h-10 data-[size=sm]:rounded-full'

const storeChipEditClass =
  'h-10 gap-1.5 rounded-full border-transparent bg-black px-4 font-plex text-sm font-medium text-white shadow-none hover:bg-black/90 hover:text-white data-[size=sm]:h-10 data-[size=sm]:rounded-full'

const PRODUCT_TAGS = [
  {
    key: 'digital',
    label: 'DIGITAL',
    show: (p: ProductDetail) => Boolean(p.isDigital),
    className: 'bg-[#2563EB] text-white',
  },
  {
    key: 'new',
    label: 'NEW!',
    show: (p: ProductDetail) => Boolean(p.isNew),
    className: 'bg-[#DAFF0F] text-black',
  },
  {
    key: 'sale',
    label: 'SALE!',
    show: (p: ProductDetail) => Boolean(p.isOnSale),
    className: 'bg-[#E24343] text-white',
  },
  {
    key: 'customisable',
    label: 'CUSTOMISABLE',
    show: (p: ProductDetail) => Boolean(p.isCustomisable),
    className: 'bg-[#7040F4] text-white',
  },
] as const

type ProductDetailViewProps = {
  product: ProductDetail
  site: Site
  siteSlug: string
  isUnpublished?: boolean
  hasVariantGroup?: boolean
}

export const ProductDetailView = ({
  product,
  site,
  siteSlug,
  isUnpublished = false,
  hasVariantGroup = false,
}: ProductDetailViewProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const navigate = useNavigate()
  const siteId = site.siteId
  const publishMutation = usePublishProduct(siteId)
  const [addStockOpen, setAddStockOpen] = useState(false)
  const galleryItems = getProductGalleryItems(siteId, product)
  const storefrontUrl = getProductStorefrontUrl(site, product.slug)
  const averageRating = product.rating ?? 0
  const totalReviews = product.reviews ?? 0
  const showRating = totalReviews > 0 || averageRating > 0
  const restrictPublish = product.restrictPublish === true
  const restrictPublishReason = product.restrictPublishReason
  const priceDiscount = discountPercentOff(product.price, product.originalPrice)
  const showOriginalPrice =
    product.originalPrice != null && product.originalPrice > product.price
  const visibleTags = PRODUCT_TAGS.filter((tag) => tag.show(product))

  const handleViewInStore = () => {
    if (isUnpublished) {
      toast.info('Publish this product before viewing it in your store.')
      return
    }
    if (!storefrontUrl) {
      toast.error('Store link is not available for this product.')
      return
    }
    window.open(storefrontUrl, '_blank', 'noopener,noreferrer')
  }

  const handlePublish = async () => {
    try {
      await publishMutation.mutateAsync(product._id)
      toast.success('Product published')
      navigate(siteProductDetailPath(siteSlug, product._id))
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not publish product'))
    }
  }

  return (
    <>
      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-1 flex-col pt-4 2xl:max-w-6xl">
        <div className="flex-1 space-y-6 max-md:space-y-4">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <AppBreadcrumbs
              items={[
                {
                  label: 'Products',
                  href: isUnpublished
                    ? siteUnpublishedProductsPath(siteSlug)
                    : siteProductsPath(siteSlug),
                },
                { label: product.name },
              ]}
            />
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <div
                className={`flex items-center gap-2 ${isUnpublished ? '' : 'max-lg:hidden'}`}
              >
                <Button
                  type="button"
                  size="sm"
                  className={`hidden lg:inline-flex ${storeChipEditClass}`}
                  onClick={() =>
                    navigate(
                      siteProductEditPath(siteSlug, product._id, isUnpublished)
                    )
                  }
                >
                  <PencilIcon className="size-4" aria-hidden="true" />
                  Edit
                </Button>
                {isUnpublished ? (
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5"
                    loading={publishMutation.isPending}
                    disabled={restrictPublish}
                    onClick={() => void handlePublish()}
                  >
                    <UploadIcon className="size-4" aria-hidden="true" />
                    Publish
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={storeChipButtonClass}
                    onClick={handleViewInStore}
                  >
                    <ExternalLinkIcon className="size-4" aria-hidden="true" />
                    View in store
                  </Button>
                )}
              </div>
            </div>
          </div>
          <div className="mx-auto w-full space-y-6 max-md:space-y-4">
            {isUnpublished ? (
              <div
                className={`mb-6 flex gap-3 rounded-lg border px-4 py-3 ${
                  restrictPublish
                    ? 'border-destructive/30 bg-destructive/5'
                    : 'border-amber-500/30 bg-amber-500/5'
                }`}
              >
                <AlertTriangleIcon
                  className={`mt-0.5 size-5 shrink-0 ${
                    restrictPublish ? 'text-destructive' : 'text-amber-600'
                  }`}
                  aria-hidden="true"
                />
                <div className="space-y-1 text-sm">
                  {restrictPublish ? (
                    <>
                      <p className="font-medium text-foreground">
                        This product cannot be published right now.
                      </p>
                      {restrictPublishReason ? (
                        <p className="text-muted-foreground">
                          {restrictPublishReason}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-muted-foreground">
                      This product is unpublished and will not be listed on your
                      store. Publish now to make this product available for
                      sale.
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            <div className="grid min-w-0 gap-8 xl:grid-cols-2">
              <div className="min-w-0 space-y-4">
                <ProductImageGallery
                  items={galleryItems}
                  productName={product.name}
                />
              </div>

              <div className="min-w-0 space-y-5">
                <div className="space-y-2">
                  <div className="flex w-full items-center justify-between gap-2">
                    <ProductStockBadge product={product} />
                    {product.productCode ? (
                      <p className="ml-auto text-right text-xs text-muted-foreground sm:text-sm">
                        Product Code: {product.productCode}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-lg font-semibold text-foreground">
                        {product.name}
                      </h2>
                      {showRating ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-sm transition-colors hover:bg-muted"
                          onClick={() => {
                            document
                              .getElementById('product-reviews')
                              ?.scrollIntoView({ behavior: 'smooth' })
                          }}
                        >
                          <ProductRatingStars
                            rating={averageRating}
                            size="sm"
                          />
                          <span className="font-medium tabular-nums text-foreground">
                            {averageRating.toFixed(1)}
                          </span>
                        </button>
                      ) : null}
                    </div>
                    {product.brand ? (
                      <p className="text-sm text-muted-foreground">
                        {product.brand}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-semibold tabular-nums text-foreground">
                    {formatProductPrice(product.price, currencySymbol)}
                  </span>
                  {showOriginalPrice ? (
                    <span className="text-base text-muted-foreground line-through tabular-nums">
                      {formatProductPrice(product.originalPrice!, currencySymbol)}
                    </span>
                  ) : null}
                  {priceDiscount > 0 ? (
                    <Badge variant="destructive" className="tabular-nums">
                      {priceDiscount}% OFF
                    </Badge>
                  ) : null}
                </div>

                <div className="space-y-8">
                  <ProductMetricsCard product={product} siteId={siteId} />

                  {product.isDigital ? (
                    <ProductDigitalLinksSection
                      links={product.digitalLinks ?? []}
                      onEdit={() =>
                        navigate(
                          siteProductEditPath(
                            siteSlug,
                            product._id,
                            isUnpublished
                          )
                        )
                      }
                    />
                  ) : null}

                  <ProductStockSection
                    product={product}
                    onAddStock={() => setAddStockOpen(true)}
                  />
                  <ProductOptionsList product={product} />
                </div>

                {product.hasProductOptions && !product.isDigital ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto w-full gap-1.5 rounded-3xl border-[#E0E0E0] bg-white py-2 font-plex text-sm font-medium text-[#007AFF] shadow-none hover:bg-white hover:text-[#007AFF] md:text-[15px] dark:border-border dark:bg-background"
                    onClick={() => setAddStockOpen(true)}
                  >
                    <PlusIcon className="size-4" aria-hidden="true" />
                    Add Stock
                  </Button>
                ) : null}

                <ProductLinkedVariants
                  product={product}
                  siteId={siteId}
                  slug={siteSlug}
                  isUnpublished={isUnpublished}
                  hasVariantGroup={hasVariantGroup}
                />
              </div>
            </div>

            <div className="mb-[100px] space-y-8 md:mb-[200px]">
              <div>
                <h3 className="text-lg font-semibold text-foreground">
                  Product Description
                </h3>
                <div className="mt-3 mb-3.5 border-b border-border" />
                {product.description?.trim() ? (
                  <p className="font-plex text-[15px] leading-5.5 font-normal text-foreground whitespace-pre-wrap">
                    {product.description}
                  </p>
                ) : (
                  <p className="font-plex text-[15px] leading-5.5 font-normal text-muted-foreground">
                    No product description
                  </p>
                )}
              </div>

              <ProductFeaturesSpecsTabs product={product} />

              {!isUnpublished ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-between text-xs sm:text-sm lg:hidden"
                  onClick={handleViewInStore}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <StoreIcon className="size-4" aria-hidden="true" />
                    View this product in store
                  </span>
                  <ExternalLinkIcon
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Button>
              ) : null}

              {visibleTags.length > 0 ? (
                <div className="space-y-3">
                  <p className="font-plex text-[13px] font-medium text-foreground">
                    Tags:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {visibleTags.map((tag) => (
                      <span
                        key={tag.key}
                        className={`px-3 py-1.5 font-plex text-[13px] font-semibold ${tag.className}`}
                      >
                        {tag.label}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <div id="product-reviews">
                <ProductReviewsSection
                  product={product}
                  siteSlug={siteSlug}
                  isUnpublished={isUnpublished}
                />
              </div>

              {!isUnpublished && (
                <ResourceActivity
                  siteId={siteId}
                  resourceType="product"
                  resourceId={product._id}
                  refreshSignal={product}
                />
              )}
            </div>
          </div>
        </div>
        <div
          className={cn(
            'page-sticky-footer',
            'lg:hidden'
          )}
        >
          <div className="flex w-full items-center gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1 gap-1.5"
              onClick={() =>
                navigate(
                  siteProductEditPath(siteSlug, product._id, isUnpublished)
                )
              }
            >
              <PencilIcon className="size-4" aria-hidden="true" />
              Edit product
            </Button>
            <Button
              type="button"
              className="flex-1 gap-1.5"
              onClick={() => void shareProduct(storefrontUrl, product.name)}
            >
              <Share2Icon className="size-4" aria-hidden="true" />
              Share link
            </Button>
          </div>
        </div>
      </div>

      <AddStockDialog
        open={addStockOpen}
        onOpenChange={setAddStockOpen}
        product={product}
        siteId={siteId}
      />
    </>
  )
}

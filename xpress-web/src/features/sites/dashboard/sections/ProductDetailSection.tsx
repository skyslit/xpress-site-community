import { useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteProductsPath, siteUnpublishedProductsPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import {
  useProduct,
  useProductDigitalAssets,
  useProductLinkedOptions,
} from '../hooks/useProducts'
import { ProductDetailView } from '../components/products/product-detail/ProductDetailView'
import {
  mapLinkedMappingsToVariants,
  type ProductDetail,
} from '../lib/product-detail'

export const ProductDetailSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { slug = '', productId = '' } = useParams<{ slug: string; productId: string }>()
  const siteId = site.siteId
  const isUnpublished = searchParams.get('unpublished') === 'true'

  const { data: apiProduct, isPending, isError, error, refetch } = useProduct(
    siteId,
    productId,
    { unpublished: isUnpublished },
  )

  const isDigital = apiProduct?.isDigital === true

  const { data: linkedOptions } = useProductLinkedOptions(
    siteId,
    productId,
    Boolean(apiProduct) && !isUnpublished,
  )
  const { data: digitalAssets } = useProductDigitalAssets(
    siteId,
    productId,
    isDigital,
  )

  const product = useMemo((): ProductDetail | null => {
    if (!apiProduct) return null
    return {
      ...apiProduct,
      linkedVariants: isUnpublished
        ? undefined
        : mapLinkedMappingsToVariants(
            linkedOptions?.document?.mappings,
            apiProduct._id,
          ),
      digitalLinks: isDigital ? (digitalAssets?.assets[0]?.links ?? []) : undefined,
    }
  }, [apiProduct, linkedOptions, digitalAssets, isDigital, isUnpublished])

  usePageTitle(
    product ? `${product.name} · Products · ${site.name}` : `Product · ${site.name}`,
  )

  if (isPending) {
    return <ScreenLoader label="Loading product" />
  }

  if (isError || !product) {
    return (
      <div className="space-y-6">
        <ErrorState
          title="Couldn't load product"
          description={productsErrorMessage(
            error,
            'This product may have been removed or the link is invalid.',
          )}
          onRetry={() => void refetch()}
        />
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              navigate(
                isUnpublished ? siteUnpublishedProductsPath(slug) : siteProductsPath(slug),
              )
            }
          >
            Back to products
          </Button>
        </div>
      </div>
    )
  }

  const hasVariantGroup = !isUnpublished && !!linkedOptions?.productVariantId

  return (
    <ProductDetailView
      product={product}
      site={site}
      siteSlug={slug}
      isUnpublished={isUnpublished}
      hasVariantGroup={hasVariantGroup}
    />
  )
}

export default ProductDetailSection

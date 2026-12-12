import { useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { siteProductsPath, siteProductDetailPath, siteUnpublishedProductsPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useProduct, useProductDigitalAssets } from '../hooks/useProducts'
import { EditProductForm } from '../components/products/edit-product/EditProductForm'
import { apiProductToEditFormState } from '../lib/product-edit-form'

export const EditProductSection = () => {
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

  const { data: digitalAssets, isPending: digitalPending } = useProductDigitalAssets(
    siteId,
    productId,
    isDigital,
  )

  const initialForm = useMemo(() => {
    if (!apiProduct) return null
    const digitalLinks = isDigital ? (digitalAssets?.assets[0]?.links ?? []) : []
    return apiProductToEditFormState(apiProduct, digitalLinks)
  }, [apiProduct, digitalAssets, isDigital])

  if (isPending || (isDigital && digitalPending)) {
    return <ScreenLoader label="Loading product" />
  }

  if (isError || !apiProduct || !initialForm) {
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
                isUnpublished
                  ? siteUnpublishedProductsPath(slug)
                  : siteProductsPath(slug),
              )
            }
          >
            Back to products
          </Button>
        </div>
      </div>
    )
  }

  return (
    <EditProductForm
      key={productId}
      siteId={siteId}
      slug={slug}
      siteName={site.name}
      productName={apiProduct.name}
      productSlug={apiProduct.slug}
      initialForm={initialForm}
      isUnpublished={isUnpublished}
      onCancel={() =>
        navigate(siteProductDetailPath(slug, productId, isUnpublished))
      }
    />
  )
}

export default EditProductSection

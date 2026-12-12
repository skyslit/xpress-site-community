import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDashboardPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { apiErrorMessage } from '@/lib/http/errors'
import { AbandonedCartDetailView } from '../components/abandoned-carts/AbandonedCartDetailView'
import { useAbandonedCart } from '../hooks/useAbandonedCarts'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'

export const AbandonedCartDetailSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '', cartId = '' } = useParams<{ slug: string; cartId: string }>()
  const siteId = site.siteId

  const { data: cart, isPending, isError, error, refetch } = useAbandonedCart(siteId, cartId)

  const customerName = cart?.customerAddress?.name?.trim()
  usePageTitle(
    customerName
      ? `${customerName} · Abandoned Carts · ${site.name}`
      : `Abandoned Cart · ${site.name}`,
  )

  if (isPending) {
    return <ScreenLoader label="Loading abandoned cart" />
  }

  if (isError || !cart) {
    return (
      <div className="space-y-6">
        <ErrorState
          title="Couldn't load abandoned cart"
          description={apiErrorMessage(
            error,
            'This cart may have been recovered, cleared, or the link is invalid.',
          )}
          onRetry={() => void refetch()}
        />
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(siteDashboardPath(slug, 'abandoned-carts'))}
          >
            Back to abandoned carts
          </Button>
        </div>
      </div>
    )
  }

  return <AbandonedCartDetailView cart={cart} site={site} />
}

export default AbandonedCartDetailSection

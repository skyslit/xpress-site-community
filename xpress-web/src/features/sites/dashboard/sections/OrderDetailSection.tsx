import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDashboardPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useOrder } from '../hooks/useOrder'
import { OrderDetailView } from '../components/orders/OrderDetailView'

export const OrderDetailSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '', orderId = '' } = useParams<{ slug: string; orderId: string }>()
  const siteId = site.siteId

  const { data: order, isPending, isError, error, refetch } = useOrder(siteId, orderId)

  usePageTitle(
    order ? `${order.orderNumber} · Orders · ${site.name}` : `Order · ${site.name}`,
  )

  if (isPending) {
    return <ScreenLoader label="Loading order" />
  }

  if (isError || !order) {
    return (
      <div className="space-y-6">
        <ErrorState
          title="Couldn't load order"
          description={apiErrorMessage(
            error,
            'This order may have been removed or the link is invalid.',
          )}
          onRetry={() => void refetch()}
        />
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(siteDashboardPath(slug, 'orders'))}
          >
            Back to orders
          </Button>
        </div>
      </div>
    )
  }

  return <OrderDetailView order={order} site={site} />
}

export default OrderDetailSection

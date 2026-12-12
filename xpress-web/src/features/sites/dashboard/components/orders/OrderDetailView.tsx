import { useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { toast } from 'sonner'
import { siteDashboardPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import type { Site } from '@/features/sites/api/sites.api'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import {
  buildOrderDocumentPdfUrl,
  CANCELLATION_REJECTION_REASONS,
  isShiprocketShipment,
  type ShippingLabelPaperSize,
} from '../../lib/order-detail'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchShipmentBookUrl,
  fetchShipmentConnectUrl,
  fetchShipmentProviders,
} from '@/features/sites/api/shipment-providers.api'
import { ShipmentPluginDialog } from './ShipmentPluginDialog'
import { useOrderMutations } from '../../hooks/useOrder'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { OrderActionBar, OrderDetailMobileFooter } from './order-detail/OrderActionBar'
import { OrderCancellationBanner } from './order-detail/OrderCancellationBanner'
import { OrderDetailHeader } from './order-detail/OrderDetailHeader'
import {
  OrderCustomerNoteSection,
  OrderCustomerSection,
  OrderDeliveryAddressSection,
  OrderPaymentSection,
  OrderShippingDetailsSection,
} from './order-detail/OrderInfoSections'
import { OrderItemsSection } from './order-detail/OrderItemsSection'
import { OrderPaymentDialog } from './order-detail/OrderPaymentDialog'
import { OrderRejectCancellationDialog } from './order-detail/OrderRejectCancellationDialog'
import { OrderShippingDialog } from './order-detail/OrderShippingDialog'
import { OrderShiprocketSection } from './order-detail/OrderShiprocketSection'
import { OrderStatusDialog } from './order-detail/OrderStatusDialog'
import { ResourceActivity } from '../activity/ResourceActivity'
import { OrderTotalsSection } from './order-detail/OrderTotalsSection'

type OrderDetailViewProps = {
  order: StoreOrder
  site: Site
}

type PendingConfirm = {
  title: string
  description: string
  confirmLabel: string
  variant?: 'default' | 'destructive'
  action: () => Promise<void>
}

export const OrderDetailView = ({ order, site }: OrderDetailViewProps) => {
  const navigate = useNavigate()
  const { slug: siteSlug = '' } = useParams<{ slug: string }>()
  const { siteCountry } = useSiteDashboardContext()
  const showShiprocket = siteCountry.isIndia
  const siteId = site.siteId
  const {
    updateStatusMutation,
    rejectCancellationMutation,
    deleteMutation,
    patchShippingMutation,
  } = useOrderMutations(siteId, order._id)
  const queryClient = useQueryClient()
  const { data: shipmentProviders = [] } = useQuery({
    queryKey: ['shipment-providers', siteId],
    queryFn: () => fetchShipmentProviders(siteId),
    enabled: Boolean(siteId) && showShiprocket,
  })

  const [statusDialogOpen, setStatusDialogOpen] = useState(false)
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [shippingDialogOpen, setShippingDialogOpen] = useState(false)
  const [pluginUrl, setPluginUrl] = useState('')
  const [pluginOpen, setPluginOpen] = useState(false)
  const [actionConfirmOpen, setActionConfirmOpen] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null)
  const [shippingCourier, setShippingCourier] = useState(order.shippingSettings?.courier ?? '')
  const [shippingTrackingId, setShippingTrackingId] = useState(
    order.shippingSettings?.trackingId ?? '',
  )
  const [rejectionReasonId, setRejectionReasonId] = useState<string>(
    CANCELLATION_REJECTION_REASONS[0].id,
  )
  const [customRejectionReason, setCustomRejectionReason] = useState('')

  const isUpdating =
    updateStatusMutation.isPending ||
    rejectCancellationMutation.isPending ||
    deleteMutation.isPending ||
    patchShippingMutation.isPending

  const requestConfirm = (confirm: PendingConfirm) => {
    setPendingConfirm(confirm)
    setActionConfirmOpen(true)
  }

  const runPendingConfirm = async () => {
    if (!pendingConfirm) return
    try {
      await pendingConfirm.action()
      setActionConfirmOpen(false)
      setPendingConfirm(null)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Something went wrong'))
    }
  }

  const handleStatusUpdate = async (status: string) => {
    await updateStatusMutation.mutateAsync({ status })
    toast.success('Order status updated')
    setStatusDialogOpen(false)
  }

  const handlePaymentUpdate = async (paymentStatus: string) => {
    await updateStatusMutation.mutateAsync({ paymentStatus })
    toast.success('Payment status updated')
    setPaymentDialogOpen(false)
  }

  const confirmStatusUpdate = (
    nextStatus: string,
    label: string,
    title = `Change order status to ${label}?`,
  ) => {
    requestConfirm({
      title,
      description: 'The customer will receive an email about this status change.',
      confirmLabel: label,
      action: () => handleStatusUpdate(nextStatus),
    })
  }

  const confirmPaymentUpdate = (paymentStatus: string, label: string) => {
    requestConfirm({
      title: `Update payment to ${label.toLowerCase()}?`,
      description:
        paymentStatus === 'paid'
          ? 'The customer may receive a digital download email if this order includes digital products.'
          : 'This updates the payment status for this order.',
      confirmLabel: label,
      action: () => handlePaymentUpdate(paymentStatus),
    })
  }

  const confirmCancelOrder = () => {
    requestConfirm({
      title: 'Cancel this order?',
      description: 'Stock will be restored and the customer will be notified.',
      confirmLabel: 'Cancel order',
      variant: 'destructive',
      action: () => handleStatusUpdate('cancelled'),
    })
  }

  const handleRejectCancellation = async () => {
    const rejectionReason =
      rejectionReasonId === 'other'
        ? customRejectionReason.trim()
        : CANCELLATION_REJECTION_REASONS.find((r) => r.id === rejectionReasonId)?.label

    if (!rejectionReason) {
      toast.error('Please provide a rejection reason')
      return
    }

    try {
      await rejectCancellationMutation.mutateAsync({
        rejectionReason,
        rejectionReasonId,
      })
      toast.success('Cancellation request rejected')
      setRejectDialogOpen(false)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not reject cancellation'))
    }
  }

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync()
      toast.success('Order deleted')
      navigate(siteDashboardPath(siteSlug, 'orders'))
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not delete order'))
    }
  }

  const openShippingDialog = () => {
    setShippingCourier(order.shippingSettings?.courier ?? '')
    setShippingTrackingId(order.shippingSettings?.trackingId ?? '')
    setShippingDialogOpen(true)
  }

  const handleSaveShipping = async () => {
    try {
      await patchShippingMutation.mutateAsync({
        courier: shippingCourier,
        trackingId: shippingTrackingId,
      })
      toast.success('Shipping details updated')
      setShippingDialogOpen(false)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not update shipping details'))
    }
  }

  const openDocumentPdf = (
    docSlug: 'invoice' | 'shipping-label',
    paperSize: ShippingLabelPaperSize = 'A4',
  ) => {
    const url = buildOrderDocumentPdfUrl(order, site, docSlug, paperSize)
    if (!url) {
      toast.error('Could not generate document URL')
      return
    }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const openShippingLabelPdf = (paperSize: ShippingLabelPaperSize) =>
    openDocumentPdf('shipping-label', paperSize)

  const status = order.status.toLowerCase()
  const shiprocketScheduled = isShiprocketShipment(order)
  const showSchedulePickup =
    showShiprocket && status === 'confirmed' && !shiprocketScheduled
  const activeProvider = shipmentProviders.find((provider) => provider.id === order.shipmentProvider)
    || shipmentProviders.find((provider) => provider.connected)
    || shipmentProviders[0]
  const providerLabel = activeProvider?.label || activeProvider?.name || ''

  const openSchedulePickup = async () => {
    if (!activeProvider) {
      toast.error('No shipment provider is available')
      return
    }
    try {
      const url = activeProvider.connected
        ? await fetchShipmentBookUrl(siteId, activeProvider.id, order._id)
        : await fetchShipmentConnectUrl(siteId, activeProvider.id)
      setPluginUrl(url)
      setPluginOpen(true)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not open pickup scheduling'))
    }
  }

  const closePlugin = (open: boolean) => {
    setPluginOpen(open)
    if (!open) {
      void queryClient.invalidateQueries({ queryKey: ['shipment-providers', siteId] })
      void queryClient.invalidateQueries({ queryKey: ['store-order', siteId, order._id] })
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
    <div className="flex flex-col gap-6 sm:gap-8 max-lg:gap-4 xl:grid xl:grid-cols-[minmax(0,5fr)_minmax(0,2fr)] xl:items-start xl:gap-4">
      <OrderDetailHeader
        order={order}
        isUpdating={isUpdating}
        ordersHref={siteDashboardPath(siteSlug, 'orders')}
        onEditPaymentStatus={() => setPaymentDialogOpen(true)}
        onEditOrderStatus={() => setStatusDialogOpen(true)}
        onCancelOrder={confirmCancelOrder}
        onDeleteClick={() => setDeleteDialogOpen(true)}
        className="max-lg:order-1 lg:max-xl:order-1 xl:col-span-2"
      />

      <OrderCancellationBanner
        order={order}
        isUpdating={isUpdating}
        onRejectRequest={() => setRejectDialogOpen(true)}
        className="max-lg:order-4 lg:max-xl:order-2 xl:col-span-2"
      />

      <OrderActionBar
        order={order}
        isUpdating={isUpdating}
        showSchedulePickup={showSchedulePickup}
        onConfirmPaymentPaid={() => confirmPaymentUpdate('paid', 'Mark as paid')}
        onEditPaymentStatus={() => setPaymentDialogOpen(true)}
        onConfirmOrder={() =>
          confirmStatusUpdate('confirmed', 'Confirm order', 'Confirm this order?')
        }
        onSchedulePickup={() => void openSchedulePickup()}
        onMarkShipped={() =>
          confirmStatusUpdate('shipped', 'Mark as shipped', 'Mark this order as shipped?')
        }
        onMarkDelivered={() =>
          confirmStatusUpdate('delivered', 'Mark as delivered', 'Mark this order as delivered?')
        }
        onEditOrderStatus={() => setStatusDialogOpen(true)}
        onCancelOrder={confirmCancelOrder}
        onPrintInvoice={() => openDocumentPdf('invoice')}
        onPrintShippingLabel={openShippingLabelPdf}
        className="max-lg:order-3 lg:mt-4 lg:max-xl:order-3 xl:col-span-2"
      />

      {shiprocketScheduled ? (
        <OrderShiprocketSection order={order} providerLabel={providerLabel} className="max-lg:hidden lg:max-xl:order-4 xl:col-span-2" />
      ) : null}

      <div className="flex min-w-0 flex-col gap-6 sm:gap-8 max-xl:contents">
        <OrderCustomerSection order={order} className="max-lg:order-9 lg:max-xl:order-5" />
        <OrderPaymentSection order={order} className="max-lg:order-2 lg:max-xl:order-6" />
        <OrderCustomerNoteSection order={order} className="max-lg:order-8 lg:max-xl:order-9" />
        <OrderItemsSection order={order} siteId={siteId} className="max-lg:order-6 lg:max-xl:order-10" />
        <OrderTotalsSection order={order} className="max-lg:order-7 lg:max-xl:order-11 xl:mb-[200px]" />
      </div>
      <div className="flex min-w-0 flex-col gap-6 sm:gap-8 max-xl:contents xl:gap-4">
        <OrderDeliveryAddressSection
          order={order}
          isUpdating={isUpdating}
          onPrintShippingLabel={openShippingLabelPdf}
          className="max-lg:order-10 lg:max-xl:order-7"
        />
        <OrderShippingDetailsSection
          order={order}
          onEditShipping={openShippingDialog}
          showSchedulePickup={showSchedulePickup}
          onSchedulePickup={() => void openSchedulePickup()}
          providerLabel={providerLabel}
          providerLogoUrl={activeProvider?.logoUrl}
          className="max-lg:order-5 lg:max-xl:order-8"
        />
        <ResourceActivity
          siteId={siteId}
          resourceType="order"
          resourceId={order._id}
          refreshSignal={order.updatedAt}
          className="max-lg:order-11 lg:max-xl:order-12 lg:mb-[200px]"
        />
      </div>

      <OrderDetailMobileFooter
        order={order}
        isUpdating={isUpdating}
        onPrintInvoice={() => openDocumentPdf('invoice')}
        onCancelOrder={confirmCancelOrder}
        className="max-lg:order-12"
      />
    </div>

      <OrderStatusDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        order={order}
        isUpdating={isUpdating}
        onSelectStatus={(nextStatus, label) =>
          confirmStatusUpdate(nextStatus, label, `Change order status to ${label}?`)
        }
      />

      <OrderPaymentDialog
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        order={order}
        isUpdating={isUpdating}
        onSelectPaymentStatus={confirmPaymentUpdate}
      />

      <OrderRejectCancellationDialog
        open={rejectDialogOpen}
        onOpenChange={setRejectDialogOpen}
        isUpdating={isUpdating}
        rejectionReasonId={rejectionReasonId}
        customRejectionReason={customRejectionReason}
        onRejectionReasonIdChange={setRejectionReasonId}
        onCustomRejectionReasonChange={setCustomRejectionReason}
        onConfirm={() => void handleRejectCancellation()}
      />

      <OrderShippingDialog
        open={shippingDialogOpen}
        onOpenChange={setShippingDialogOpen}
        courier={shippingCourier}
        trackingId={shippingTrackingId}
        saving={patchShippingMutation.isPending}
        onCourierChange={setShippingCourier}
        onTrackingIdChange={setShippingTrackingId}
        onSave={() => void handleSaveShipping()}
      />

      <ConfirmDialog
        open={actionConfirmOpen}
        onOpenChange={(open) => {
          if (!open) setPendingConfirm(null)
          setActionConfirmOpen(open)
        }}
        title={pendingConfirm?.title ?? 'Confirm action'}
        description={pendingConfirm?.description}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Confirm'}
        variant={pendingConfirm?.variant}
        loading={updateStatusMutation.isPending}
        onConfirm={() => void runPendingConfirm()}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete order?"
        description="This permanently removes the order. Stock will be restored for any reserved items."
        confirmLabel="Delete order"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => void handleDelete()}
      />

      <ShipmentPluginDialog
        open={pluginOpen}
        url={pluginUrl}
        title={providerLabel || 'Schedule pickup'}
        onOpenChange={closePlugin}
      />
    </div>
  )
}

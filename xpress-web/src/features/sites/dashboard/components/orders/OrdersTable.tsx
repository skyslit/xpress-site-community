import { useMemo } from 'react'
import { tableFeatures, useTable } from '@tanstack/react-table'
import type { ColumnDef } from '@tanstack/react-table'
import type { StoreOrderListItem } from '@/features/sites/api/store-orders.schemas'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { OrderStatus } from '@/features/sites/components/OrderStatus'
import { PaymentStatusBadge } from '@/features/sites/components/PaymentStatusBadge'
import { selectionToggleProps } from '../../hooks/usePageSelection'
import {
  formatCurrency,
  formatOrderDate,
} from '../../lib/store-dashboard.utils'
import {
  getOrderCustomerName,
  getOrderItemCount,
  getOrderTotal,
} from '../../lib/orders-list'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { OrdersMobileList } from './OrdersMobileList'

type OrdersTableProps = {
  orders: StoreOrderListItem[]
  emptyMessage: string
  onOrderClick: (orderId: string) => void
  selectedIds: Set<string>
  headerChecked: boolean | 'indeterminate'
  selectionDisabled?: boolean
  onToggleSelect: (orderId: string, shiftKey: boolean) => void
  onToggleSelectAll: (checked: boolean) => void
}

const features = tableFeatures({})

export const OrdersTable = ({
  orders,
  emptyMessage,
  onOrderClick,
  selectedIds,
  headerChecked,
  selectionDisabled = false,
  onToggleSelect,
  onToggleSelectAll,
}: OrdersTableProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const columns = useMemo<Array<ColumnDef<typeof features, StoreOrderListItem>>>(
    () => [
      {
        id: 'select',
        header: () => (
          <Checkbox
            checked={headerChecked}
            disabled={selectionDisabled}
            aria-label="Select all on this page"
            onCheckedChange={(value) => onToggleSelectAll(value === true)}
          />
        ),
        cell: ({ row }) => {
          const order = row.original
          const selected = selectedIds.has(order._id)
          return (
            <Checkbox
              checked={selected}
              disabled={selectionDisabled}
              aria-label={`Select order ${order.orderNumber}`}
              {...selectionToggleProps(selectionDisabled, (shiftKey) =>
                onToggleSelect(order._id, shiftKey),
              )}
            />
          )
        },
        meta: { className: 'w-10' },
      },
      {
        accessorKey: 'orderNumber',
        header: 'Order',
        cell: (info) => (
          <span className="font-inter font-medium tabular-nums">{info.getValue<string>()}</span>
        ),
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: ({ row }) => getOrderCustomerName(row.original),
      },
      {
        id: 'items',
        header: 'Items',
        cell: ({ row }) => (
          <span className="font-inter text-[13px] tabular-nums">{getOrderItemCount(row.original)}</span>
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="font-inter text-[13px] font-medium tabular-nums">
            {currencySymbol}
            {formatCurrency(getOrderTotal(row.original))}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: (info) => (
          <OrderStatus
            status={info.getValue<string>()}
            variant="pill"
            className="h-5 min-h-5 px-2 py-0.5 text-xs font-medium"
          />
        ),
      },
      {
        accessorKey: 'paymentStatus',
        header: 'Payment',
        cell: ({ row }) => (
          <PaymentStatusBadge status={row.original.paymentStatus ?? 'pending'} />
        ),
      },
      {
        accessorKey: 'orderDate',
        header: 'Date',
        cell: (info) => (
          <span className="font-inter text-[13px] tabular-nums">
            {formatOrderDate(info.getValue<string>())}
          </span>
        ),
      },
    ],
    [
      currencySymbol,
      headerChecked,
      onToggleSelect,
      onToggleSelectAll,
      selectedIds,
      selectionDisabled,
    ],
  )

  const table = useTable({
    features,
    columns,
    data: orders,
    getRowId: (row) => row._id,
  })

  if (orders.length === 0) {
    return (
      <div className="rounded-lg border border-border px-4 py-8 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    )
  }

  return (
    <>
      <OrdersMobileList
        orders={orders}
        onOrderClick={onOrderClick}
        selectedIds={selectedIds}
        selectionDisabled={selectionDisabled}
        onToggleSelect={onToggleSelect}
        className="lg:hidden"
      />
      <div className="hidden overflow-hidden rounded-lg border border-border lg:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="bg-muted/50 hover:bg-muted/50">
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={header.column.id === 'select' ? 'w-10' : undefined}
                    onClick={
                      header.column.id === 'select'
                        ? (event) => event.stopPropagation()
                        : undefined
                    }
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => {
              const selected = selectedIds.has(row.original._id)
              return (
                <TableRow
                  key={row.id}
                  className="cursor-pointer hover:bg-muted/50"
                  data-state={selected ? 'selected' : undefined}
                  onClick={() => onOrderClick(row.original._id)}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      const target = event.target
                      if (
                        target instanceof HTMLElement &&
                        target.closest('input, button, [role=checkbox]')
                      ) {
                        return
                      }
                      event.preventDefault()
                      onOrderClick(row.original._id)
                    }
                  }}
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cell.column.id === 'select' ? 'w-10' : undefined}
                      onClick={
                        cell.column.id === 'select'
                          ? (event) => event.stopPropagation()
                          : undefined
                      }
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </>
  )
}

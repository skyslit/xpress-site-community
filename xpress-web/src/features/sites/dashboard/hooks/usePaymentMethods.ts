import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  connectUpiCredentials,
  fetchPaymentIntegrationStatus,
  fetchPaymentMethodCatalog,
  fetchPaymentMethods,
  updatePaymentMethods,
} from '@/features/sites/api/payment-methods.api'
import type {
  PaymentMethod,
  PaymentMethodCatalogItem,
} from '@/features/sites/api/payment-methods.schemas'
import {
  buildPaymentMethodRows,
  catalogIdentity,
  catalogInsert,
  withMethodUpdate,
  type PaymentMethodRow,
} from '@/features/sites/lib/payment-methods'
import { connectPaymentPlugin } from '@/features/sites/lib/payment-plugin-connect'

type PaymentMethodsBoard = {
  methods: PaymentMethod[]
  catalog: PaymentMethodCatalogItem[]
  rows: PaymentMethodRow[]
}

const loadPaymentMethodsBoard = async (
  siteId: string,
): Promise<PaymentMethodsBoard> => {
  const [methods, catalog] = await Promise.all([
    fetchPaymentMethods(siteId),
    fetchPaymentMethodCatalog(siteId),
  ])

  const statuses = await Promise.all(
    catalog.map(async (item) => {
      const status = await fetchPaymentIntegrationStatus(siteId, item.id)
      return [item.id, status] as const
    }),
  )

  return {
    methods,
    catalog,
    rows: buildPaymentMethodRows(methods, catalog, Object.fromEntries(statuses)),
  }
}

/** Keep list + board caches aligned after method writes. */
const syncPaymentMethodsCache = (
  queryClient: QueryClient,
  siteId: string,
  methods: PaymentMethod[],
) => {
  queryClient.setQueryData(queryKeys.paymentMethods.all(siteId), methods)
  queryClient.setQueryData<PaymentMethodsBoard>(
    queryKeys.paymentMethods.board(siteId),
    (previous) => {
      if (!previous) return previous
      return {
        ...previous,
        methods,
        rows: buildPaymentMethodRows(methods, previous.catalog),
      }
    },
  )
}

const requireBoardMethods = (queryClient: QueryClient, siteId: string) => {
  const board = queryClient.getQueryData<PaymentMethodsBoard>(
    queryKeys.paymentMethods.board(siteId),
  )
  if (!board) {
    throw new Error('Payment methods not loaded')
  }
  return board.methods
}

/** Methods only — used by coupons (no catalog/status fan-out). */
export const usePaymentMethods = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.paymentMethods.all(siteId ?? ''),
    queryFn: () => fetchPaymentMethods(siteId!),
    enabled: Boolean(siteId),
  })

export const usePaymentMethodsBoard = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.paymentMethods.board(siteId ?? ''),
    queryFn: () => loadPaymentMethodsBoard(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdatePaymentMethods = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (paymentMethods: PaymentMethod[]) =>
      updatePaymentMethods(siteId, paymentMethods),
    onSuccess: (_data, paymentMethods) => {
      syncPaymentMethodsCache(queryClient, siteId, paymentMethods)
    },
  })
}

export const useConnectUpi = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (upiId: string) => {
      await connectUpiCredentials(siteId, upiId)
      const next = withMethodUpdate(requireBoardMethods(queryClient, siteId), 'upi', {
        isConnected: true,
        isEnabled: true,
        upiId,
      })
      await updatePaymentMethods(siteId, next)
      return next
    },
    onSuccess: (next) => {
      syncPaymentMethodsCache(queryClient, siteId, next)
    },
  })
}

export const useConnectPaymentPlugin = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      methodId: string
      catalog: PaymentMethodCatalogItem
    }) => {
      const status = await connectPaymentPlugin(siteId, input.methodId)
      const current = requireBoardMethods(queryClient, siteId)

      if (!status.known) {
        return { methods: current, connected: false }
      }

      const next = withMethodUpdate(
        current,
        input.methodId,
        {
          isConnected: status.connected,
          ...(status.connected ? { isEnabled: true } : {}),
          ...catalogIdentity(input.catalog),
        },
        catalogInsert(input.catalog, status.connected),
      )
      await updatePaymentMethods(siteId, next)
      return { methods: next, connected: status.connected }
    },
    onSuccess: ({ methods }) => {
      syncPaymentMethodsCache(queryClient, siteId, methods)
    },
  })
}

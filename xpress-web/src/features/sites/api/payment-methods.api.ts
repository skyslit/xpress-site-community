import { client } from '@/lib/http/client'
import {
  paymentIntegrationConnectSchema,
  paymentIntegrationStatusSchema,
  paymentMethodCatalogResponseSchema,
  paymentMethodsResponseSchema,
  type PaymentMethod,
  type PaymentMethodCatalogItem,
  type PluginConnectionStatus,
} from './payment-methods.schemas'

export const fetchPaymentMethods = async (siteId: string): Promise<PaymentMethod[]> => {
  const { data } = await client.get('/sites/v1/store/payment-methods', {
    params: { siteId },
  })

  return paymentMethodsResponseSchema.parse(data).paymentMethods
}

export const updatePaymentMethods = async (
  siteId: string,
  paymentMethods: PaymentMethod[],
) => {
  await client.put(
    '/sites/v1/store/payment-methods',
    { paymentMethods },
    { params: { siteId } },
  )
}

export const fetchPaymentMethodCatalog = async (
  siteId: string,
): Promise<PaymentMethodCatalogItem[]> => {
  const { data } = await client.get('/sites/v1/store/payment-methods-v2', {
    params: { siteId },
  })
  return paymentMethodCatalogResponseSchema.parse(data).paymentMethods
}

export const fetchPaymentIntegrationStatus = async (
  siteId: string,
  methodId: string,
): Promise<PluginConnectionStatus> => {
  try {
    const { data } = await client.get(
      `/sites/v1/store/integrations/payment/${encodeURIComponent(methodId)}/status`,
      { params: { siteId } },
    )
    const parsed = paymentIntegrationStatusSchema.parse(data)
    return { connected: parsed.connected, known: true }
  } catch {
    return { connected: false, known: false }
  }
}

export const fetchPaymentIntegrationConnectUrl = async (
  siteId: string,
  methodId: string,
): Promise<string> => {
  const { data } = await client.get(
    `/sites/v1/store/integrations/payment/${encodeURIComponent(methodId)}/connect`,
    { params: { siteId } },
  )
  return paymentIntegrationConnectSchema.parse(data).url
}

export const connectUpiCredentials = async (siteId: string, upiId: string) => {
  await client.post(
    '/sites/v1/store/upi-credentials',
    { upiId },
    { params: { siteId } },
  )
}

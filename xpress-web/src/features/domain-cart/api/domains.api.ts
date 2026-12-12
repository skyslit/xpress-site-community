import { domainsClient } from '@/lib/http/domains-client'
import { getBaseDomain } from '@/lib/get-base-domain'
import type {
  DomainPurchaseOrder,
  DomainSearchResponse,
  OrderResponse,
  SendOtpResponse,
} from '../types'

export const getPaymentsBaseUrl = () => `https://payments.${getBaseDomain()}`

export const searchDomains = async (
  word: string,
  siteId: string | null,
) => {
  const { data } = await domainsClient.post<DomainSearchResponse>(
    '/api/v1/domains/search',
    { word, siteId },
  )
  return data
}

export const sendDomainOtp = async (payload: {
  email: string
  name: string
  domain: string
  siteId?: string
}) => {
  const { data } = await domainsClient.post<SendOtpResponse>(
    '/api/v1/auth/send-otp',
    payload,
  )
  return data
}

export const createDomainOrder = async (
  orderData: DomainPurchaseOrder,
  otp: string,
  otpToken: string,
) => {
  const gstin = orderData.gstin?.trim()
  const { data } = await domainsClient.post<OrderResponse>('/api/v1/orders', {
    domain: orderData.domain,
    years: orderData.years,
    firstName: orderData.firstName,
    lastName: orderData.lastName,
    address1: orderData.address1,
    address2: orderData.address2,
    city: orderData.city,
    stateProvince: orderData.stateProvince,
    postalCode: orderData.postalCode,
    country: orderData.country,
    emailAddress: orderData.emailAddress,
    phone: orderData.phone,
    ...(gstin ? { gstin } : {}),
    otp,
    otpToken,
    siteId: orderData.siteId,
  })
  return data
}

export const buyFreeDomain = async (orderId: string, siteId: string) => {
  const { data } = await domainsClient.post('/api/v1/domain/buy', {
    orderId,
    siteId,
  })
  return data
}

export const getDomainPurchasePaymentUrl = (
  orderId: string,
  siteId: string,
  redirectUri?: string | null,
) => {
  let url = `${getPaymentsBaseUrl()}/domain/purchase/orders/${orderId}?siteId=${siteId}`
  if (redirectUri) {
    url += `&redirectUri=${encodeURIComponent(redirectUri)}`
  }
  return url
}

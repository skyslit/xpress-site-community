import { env } from '@/config/env'
import {
  createOrderResultSchema,
  inAppSaleCartSchema,
  type CheckoutContextMode,
  type CreateOrderResult,
  type InAppSaleApiError,
  type InAppSaleCart,
  type InAppSaleCustomerAddress,
} from './in-app-sale.types'

const LOCAL_RENDERER = Boolean(env.VITE_LOCAL_RENDERER_URL)

function storeRequest(baseUrl: string, path: string, init: RequestInit) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Do-Not-Redirect': '1',
  }
  if (LOCAL_RENDERER) {
    headers['X-Site-Domain'] = new URL(baseUrl).hostname
  }
  return fetch(LOCAL_RENDERER ? path : `${baseUrl}${path}`, { ...init, headers })
}

async function parseCartResponse(response: Response): Promise<InAppSaleCart> {
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    const error = new Error(
      (data as { message?: string; error?: string }).message ||
        (data as { error?: string }).error ||
        'Cart request failed',
    ) as InAppSaleApiError
    throw error
  }

  const cartPayload = (data as { cart?: unknown }).cart
  if (cartPayload == null) {
    throw new Error('Cart response missing cart payload')
  }

  return inAppSaleCartSchema.parse(cartPayload)
}

async function parseOrderResponse(response: Response): Promise<CreateOrderResult> {
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    const error = new Error(
      (data as { message?: string; error?: string }).message ||
        (data as { error?: string }).error ||
        'Failed to create order',
    ) as InAppSaleApiError
    error.code = (data as { error?: string }).error
    throw error
  }

  return createOrderResultSchema.parse(data)
}

export async function createInAppSaleCart(baseUrl: string): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/cart', {
    method: 'POST',
    body: JSON.stringify({ type: 'in-app-sale' }),
  })
  return parseCartResponse(response)
}

type CartItemRequestOptions = {
  disableCartView?: boolean
}

export async function addInAppSaleCartItem(
  baseUrl: string,
  cartId: string,
  productId: string,
  quantity: number,
  extras?: Record<string, string>,
  customPrice?: number,
  options?: CartItemRequestOptions,
): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/cart/items', {
    method: 'POST',
    body: JSON.stringify({
      cartId,
      productId,
      quantity,
      extras: extras && Object.keys(extras).length > 0 ? extras : undefined,
      customPrice,
      ...(options?.disableCartView ? { disableCartView: true } : {}),
    }),
  })
  return parseCartResponse(response)
}

export async function updateInAppSaleCartItem(
  baseUrl: string,
  cartId: string,
  productId: string,
  quantity: number,
  extras?: Record<string, string>,
  options?: CartItemRequestOptions,
): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/cart/items', {
    method: 'PUT',
    body: JSON.stringify({
      cartId,
      productId,
      quantity,
      extras: extras && Object.keys(extras).length > 0 ? extras : undefined,
      ...(options?.disableCartView ? { disableCartView: true } : {}),
    }),
  })
  return parseCartResponse(response)
}

export async function removeInAppSaleCartItem(
  baseUrl: string,
  cartId: string,
  productId: string,
  extras?: Record<string, string>,
  options?: CartItemRequestOptions,
): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/cart/items', {
    method: 'DELETE',
    body: JSON.stringify({
      cartId,
      productId,
      extras: extras && Object.keys(extras).length > 0 ? extras : undefined,
      ...(options?.disableCartView ? { disableCartView: true } : {}),
    }),
  })
  return parseCartResponse(response)
}

export async function clearInAppSaleCart(
  baseUrl: string,
  cartId: string,
): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/cart/clear', {
    method: 'POST',
    body: JSON.stringify({ cartId }),
  })
  return parseCartResponse(response)
}

export async function applyInAppSaleCoupon(
  baseUrl: string,
  cartId: string,
  code: string,
): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/coupons/apply', {
    method: 'POST',
    body: JSON.stringify({ cartId, code }),
  })
  return parseCartResponse(response)
}

export async function removeInAppSaleCoupon(
  baseUrl: string,
  cartId: string,
  code: string,
): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/coupons/remove', {
    method: 'POST',
    body: JSON.stringify({ cartId, code }),
  })
  return parseCartResponse(response)
}

export async function saveInAppSaleCheckoutContext(
  baseUrl: string,
  cartId: string,
  customerAddress: InAppSaleCustomerAddress,
  mode: CheckoutContextMode,
  options?: {
    deliveryOptionId?: string
    paymentFeeDisabled?: boolean
  },
): Promise<InAppSaleCart> {
  const response = await storeRequest(baseUrl, '/store/cart/checkout-context', {
    method: 'POST',
    body: JSON.stringify({
      cartId,
      customerAddress,
      mode,
      deliveryOptionId: options?.deliveryOptionId,
      paymentFeeDisabled: options?.paymentFeeDisabled,
    }),
  })
  return parseCartResponse(response)
}

export async function createInAppSaleOrder(
  baseUrl: string,
  cartId: string,
  origin: string,
): Promise<CreateOrderResult> {
  const response = await storeRequest(baseUrl, '/store/orders', {
    method: 'POST',
    body: JSON.stringify({ cartId, origin }),
  })
  return parseOrderResponse(response)
}

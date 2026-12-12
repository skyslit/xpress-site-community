import { useCallback, useEffect, useRef, useState } from 'react'
import {
  addInAppSaleCartItem,
  applyInAppSaleCoupon,
  clearInAppSaleCart,
  createInAppSaleCart,
  createInAppSaleOrder,
  removeInAppSaleCartItem,
  removeInAppSaleCoupon,
  saveInAppSaleCheckoutContext,
  updateInAppSaleCartItem,
} from '@/features/sites/api/in-app-sale.api'
import type { InAppSaleCart, InAppSaleCustomerAddress } from '@/features/sites/api/in-app-sale.types'
import {
  getCheckoutErrorMessage,
} from '@/features/sites/api/in-app-sale.types'
import type { SavedCustomer } from '@/features/sites/api/store-customers.schemas'
import type { InAppSaleProduct } from '@/features/sites/lib/in-app-sale/in-app-sale-product'
import {
  cartItemsToQuantities,
  findCartItem,
  getExtrasForLineKey,
  hasCustomerAddress,
} from '../lib/in-app-sale/cart-helpers'
import { getPrimaryAppliedCoupon, normalizeCouponCode } from '../lib/in-app-sale/cart-order-summary'
import { getPurchaseLineBaseKey } from '../lib/in-app-sale/product-stock'
import { useSiteDashboardContext } from './useSiteDashboardContext'

function toCheckoutAddress(
  customer: SavedCustomer,
  fallbackCountry: string,
): InAppSaleCustomerAddress {
  const info = customer.customerInfo ?? {}
  const addr = customer.deliveryAddress ?? {}
  return {
    name: info.name?.trim() || addr.name?.trim() || '',
    email: info.email?.trim() || '',
    phone: info.phone?.trim() || addr.phone?.trim() || '',
    secondaryPhone: info.secondaryPhone?.trim() || '',
    address: addr.address?.trim() || '',
    city: addr.city?.trim() || '',
    state: addr.state?.trim() || '',
    pinCode: addr.pinCode?.trim() || '',
    country: addr.country?.trim() || fallbackCountry,
  }
}

function customPriceChanged(
  existingCustomPrice: number | null | undefined,
  nextCustomPrice: number | null | undefined,
): boolean {
  // undefined = omit (qty-only update); null = clear override
  if (nextCustomPrice === undefined) return false
  if (nextCustomPrice === null) return existingCustomPrice != null
  return existingCustomPrice !== nextCustomPrice
}

async function setCartLineQuantity(
  storeUrl: string,
  cart: InAppSaleCart,
  productId: string,
  extras: Record<string, string>,
  targetQuantity: number,
  customPrice?: number | null,
  disableCartView?: boolean,
): Promise<InAppSaleCart> {
  const existingItem = findCartItem(cart, productId, extras)
  const itemOptions = disableCartView ? { disableCartView: true } : undefined
  const priceForAdd = customPrice === null ? undefined : customPrice

  if (targetQuantity <= 0) {
    if (existingItem) {
      return removeInAppSaleCartItem(storeUrl, cart._id, productId, extras, itemOptions)
    }
    return cart
  }

  if (!existingItem) {
    return addInAppSaleCartItem(
      storeUrl,
      cart._id,
      productId,
      targetQuantity,
      extras,
      priceForAdd,
      itemOptions,
    )
  }

  if (customPriceChanged(existingItem.customPrice, customPrice)) {
    const cleared = await removeInAppSaleCartItem(
      storeUrl,
      cart._id,
      productId,
      extras,
      itemOptions,
    )
    return addInAppSaleCartItem(
      storeUrl,
      cleared._id,
      productId,
      targetQuantity,
      extras,
      priceForAdd,
      itemOptions,
    )
  }

  if (existingItem.quantity !== targetQuantity) {
    return updateInAppSaleCartItem(
      storeUrl,
      cart._id,
      productId,
      targetQuantity,
      extras,
      itemOptions,
    )
  }

  return cart
}

export function useInAppSaleCart(storeUrl: string | null, orderOrigin: string | null) {
  const { country } = useSiteDashboardContext()
  const [cart, setCart] = useState<InAppSaleCart | null>(null)
  const [loading, setLoading] = useState(false)
  const [initError, setInitError] = useState<string | null>(null)
  const orderCreatedRef = useRef(false)
  const cartRef = useRef<InAppSaleCart | null>(null)
  const cartIdRef = useRef<string | null>(null)
  const mutationQueueRef = useRef(Promise.resolve())

  const syncCart = useCallback((next: InAppSaleCart | null) => {
    cartRef.current = next
    cartIdRef.current = next?._id ?? null
    setCart(next)
  }, [])

  const withCartMutation = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const execute = async () => {
      setLoading(true)
      try {
        return await fn()
      } finally {
        setLoading(false)
      }
    }

    const next = mutationQueueRef.current.then(execute, execute)
    mutationQueueRef.current = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }, [])

  useEffect(() => {
    if (!storeUrl) {
      syncCart(null)
      setInitError(null)
      return
    }

    let cancelled = false
    setInitError(null)

    void withCartMutation(async () => {
      const created = await createInAppSaleCart(storeUrl)
      if (!cancelled) syncCart(created)
    }).catch((error: unknown) => {
      if (cancelled) return
      syncCart(null)
      setInitError(error instanceof Error ? error.message : 'Could not start cart')
    })

    return () => {
      cancelled = true
      const cartId = cartIdRef.current
      if (!orderCreatedRef.current && cartId && storeUrl) {
        void clearInAppSaleCart(storeUrl, cartId)
      }
    }
  }, [storeUrl, syncCart, withCartMutation])

  const updateQuantity = useCallback(
    async (
      productId: string,
      quantity: number,
      extras?: Record<string, string>,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!storeUrl || !cartRef.current?._id) return { ok: false, error: 'Cart not ready' }
      try {
        const next = await withCartMutation(() => {
          const currentCart = cartRef.current
          if (!currentCart?._id) throw new Error('Cart not ready')
          return setCartLineQuantity(
            storeUrl,
            currentCart,
            productId,
            extras ?? {},
            quantity,
            undefined,
            hasCustomerAddress(currentCart.customerAddress),
          )
        })
        syncCart(next)
        return { ok: true }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Failed to update cart' }
      }
    },
    [storeUrl, syncCart, withCartMutation],
  )

  const applySelectionsToCart = useCallback(
    async (
      selections: Record<string, number>,
      findProduct: (productId: string) => InAppSaleProduct | undefined,
      customPrices: Record<string, number | null>,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!storeUrl) return { ok: false, error: 'Store URL not configured' }

      try {
        const syncedCart = await withCartMutation(async () => {
          let nextCart = cartRef.current
          if (!nextCart?._id) {
            nextCart = await createInAppSaleCart(storeUrl)
          }

          const currentQuantities = cartItemsToQuantities(nextCart.items)
          const allLineKeys = new Set([
            ...Object.keys(selections),
            ...Object.keys(currentQuantities),
          ])
          const keepCheckout = hasCustomerAddress(nextCart.customerAddress)

          try {
            for (const lineKey of allLineKeys) {
              const targetQuantity = selections[lineKey] ?? 0
              const currentQuantity = currentQuantities[lineKey] ?? 0
              const customPrice = customPrices[getPurchaseLineBaseKey(lineKey)]
              const lineInfo = getExtrasForLineKey(nextCart, lineKey, findProduct)

              if (!lineInfo) {
                if (targetQuantity > 0) {
                  throw new Error('Unable to resolve one or more selected products')
                }
                continue
              }

              const existingItem = findCartItem(nextCart, lineInfo.productId, lineInfo.extras)
              if (
                targetQuantity === currentQuantity &&
                !customPriceChanged(existingItem?.customPrice, customPrice)
              ) {
                continue
              }

              nextCart = await setCartLineQuantity(
                storeUrl,
                nextCart,
                lineInfo.productId,
                lineInfo.extras,
                targetQuantity,
                customPrice,
                keepCheckout,
              )
            }

            return nextCart
          } catch (error) {
            if (nextCart) syncCart(nextCart)
            throw error
          }
        })

        syncCart(syncedCart)
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to update cart',
        }
      }
    },
    [storeUrl, syncCart, withCartMutation],
  )

  const setCustomer = useCallback(
    async (customer: SavedCustomer): Promise<{ ok: boolean; error?: string }> => {
      if (!storeUrl || !cartRef.current?._id) return { ok: false, error: 'Cart not ready' }
      try {
        const address = toCheckoutAddress(customer, country)
        const next = await withCartMutation(() => {
          const currentCart = cartRef.current
          if (!currentCart?._id) throw new Error('Cart not ready')
          return saveInAppSaleCheckoutContext(storeUrl, currentCart._id, address, 'update-location')
        })
        syncCart(next)
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to save customer',
        }
      }
    },
    [storeUrl, syncCart, withCartMutation, country],
  )

  const updateDeliveryOption = useCallback(
    async (deliveryOptionId: string): Promise<{ ok: boolean; error?: string }> => {
      const previewCart = cartRef.current
      if (!storeUrl || !previewCart?._id) return { ok: false, error: 'Cart not ready' }
      if (!hasCustomerAddress(previewCart.customerAddress)) {
        return { ok: false, error: 'Please select a customer first' }
      }
      if (previewCart.selectedDeliveryOptionId === deliveryOptionId) return { ok: true }

      try {
        const next = await withCartMutation(() => {
          const currentCart = cartRef.current
          if (!currentCart?._id || !currentCart.customerAddress) throw new Error('Cart not ready')
          return saveInAppSaleCheckoutContext(
            storeUrl,
            currentCart._id,
            currentCart.customerAddress,
            'update-delivery-option',
            { deliveryOptionId },
          )
        })
        syncCart(next)
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to update delivery option',
        }
      }
    },
    [storeUrl, syncCart, withCartMutation],
  )

  const applyCoupon = useCallback(
    async (rawCode: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!storeUrl || !cartRef.current?._id) return { ok: false, error: 'Cart not ready' }
      const code = normalizeCouponCode(rawCode)
      if (!code) return { ok: false, error: 'Please enter a coupon code.' }

      try {
        const next = await withCartMutation(() => {
          const currentCart = cartRef.current
          if (!currentCart?._id) throw new Error('Cart not ready')
          return applyInAppSaleCoupon(storeUrl, currentCart._id, code)
        })
        syncCart(next)
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Could not apply coupon.',
        }
      }
    },
    [storeUrl, syncCart, withCartMutation],
  )

  const removeCoupon = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!storeUrl || !cartRef.current?._id) return { ok: false, error: 'Cart not ready' }

    try {
      const next = await withCartMutation(() => {
        const currentCart = cartRef.current
        if (!currentCart?._id) throw new Error('Cart not ready')
        const primaryCoupon = getPrimaryAppliedCoupon(currentCart)
        const code = normalizeCouponCode(primaryCoupon?.code ?? '')
        if (!code) throw new Error('No coupon to remove.')
        return removeInAppSaleCoupon(storeUrl, currentCart._id, code)
      })
      syncCart(next)
      return { ok: true }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Could not remove coupon.',
      }
    }
  }, [storeUrl, syncCart, withCartMutation])

  const setPaymentFeeDisabled = useCallback(
    async (disabled: boolean): Promise<{ ok: boolean; error?: string }> => {
      const previewCart = cartRef.current
      if (!storeUrl || !previewCart?._id || !previewCart.customerAddress) {
        return { ok: false, error: 'Cart not ready' }
      }
      try {
        const next = await withCartMutation(() => {
          const currentCart = cartRef.current
          if (!currentCart?._id || !currentCart.customerAddress) throw new Error('Cart not ready')
          return saveInAppSaleCheckoutContext(
            storeUrl,
            currentCart._id,
            currentCart.customerAddress,
            'update-payment-fee-disabled',
            { paymentFeeDisabled: disabled },
          )
        })
        syncCart(next)
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to update payment fee',
        }
      }
    },
    [storeUrl, syncCart, withCartMutation],
  )

  const clearCart = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!storeUrl || !cartRef.current?._id) {
      syncCart(null)
      return { ok: true }
    }
    try {
      const next = await withCartMutation(async () => {
        let nextCart = cartRef.current
        if (!nextCart?._id) throw new Error('Cart not ready')

        // Remove lines one-by-one so checkout context (customer/delivery) is preserved.
        // Server /cart/clear rebuilds a bare cart and drops that context.
        const items = [...nextCart.items]
        const keepCheckout = hasCustomerAddress(nextCart.customerAddress)
        for (const item of items) {
          nextCart = await removeInAppSaleCartItem(
            storeUrl,
            nextCart._id,
            item.productId,
            item.extras,
            keepCheckout ? { disableCartView: true } : undefined,
          )
        }
        return nextCart
      })
      syncCart(next)
      return { ok: true }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to clear cart',
      }
    }
  }, [storeUrl, syncCart, withCartMutation])

  const createOrder = useCallback(async () => {
    const previewCart = cartRef.current
    if (!storeUrl || !previewCart?._id || !orderOrigin) throw new Error('Cart not ready')
    if (!hasCustomerAddress(previewCart.customerAddress)) {
      throw new Error('Please select a customer for this order')
    }

    try {
      const result = await withCartMutation(() => {
        const currentCart = cartRef.current
        if (!currentCart?._id) throw new Error('Cart not ready')
        return createInAppSaleOrder(storeUrl, currentCart._id, orderOrigin)
      })
      orderCreatedRef.current = true
      syncCart(null)
      return result
    } catch (error) {
      throw new Error(getCheckoutErrorMessage(error))
    }
  }, [storeUrl, orderOrigin, syncCart, withCartMutation])

  const hasCustomer = hasCustomerAddress(cart?.customerAddress)
  const isAllDigital =
    (cart?.items?.length ?? 0) > 0 &&
    cart!.items.every((item) => item.normalizedProduct?.isDigital === true)

  return {
    cart,
    loading,
    initError,
    hasCustomer,
    isAllDigital,
    updateQuantity,
    applySelectionsToCart,
    setCustomer,
    updateDeliveryOption,
    applyCoupon,
    removeCoupon,
    setPaymentFeeDisabled,
    clearCart,
    createOrder,
  }
}

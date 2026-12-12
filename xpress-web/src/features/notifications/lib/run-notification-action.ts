import { useNavigate, useParams } from 'react-router-dom'
import {
  siteDashboardPath,
  siteOrderDetailPath,
  siteProductDetailPath,
  siteProductReviewsPath,
  siteSettingsPath,
} from '@/app/router/paths'
import { isSiteOwner } from '@/features/sites/lib/site-capabilities'
import type { Site } from '@/features/sites/api/sites.api'
import { getSiteCountry } from '@/features/sites/data/countries'
import {
  getCurrentReturnPath,
  redirectToPlansPayment,
} from '@/features/sites/lib/payment-redirect'
import type { NotificationItem } from '../api/notifications.schemas'

export function useNotificationClickHandler(
  item: NotificationItem,
  onAfterAction: () => void,
  siteRoles: string[],
  site: Site,
) {
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()

  if (item.action === 'link_open') {
    const link = item.payload?.link
    if (typeof link !== 'string' || !link) return undefined
    return () => {
      window.open(link, '_blank', 'noopener,noreferrer')
      onAfterAction()
    }
  }

  if (item.action === 'open_payment_page') {
    if (!isSiteOwner(siteRoles)) return undefined
    return () => {
      onAfterAction()
      redirectToPlansPayment({
        siteId: item.siteId,
        mode: 'renew',
        returnTo: slug ? siteDashboardPath(slug) : getCurrentReturnPath(),
        countryCode: getSiteCountry(site).countryCode,
      })
    }
  }

  if (item.action === 'navigate_to_screen') {
    const path = resolveScreenPath(item, slug)
    if (!path) return undefined
    return () => {
      onAfterAction()
      navigate(path)
    }
  }

  return undefined
}

function resolveScreenPath(item: NotificationItem, slug: string): string | null {
  if (!slug) return null

  const screen = item.payload?.screen
  if (typeof screen !== 'string' || !screen) return null

  if (screen === 'ProductDetailsV2') {
    const productId = getNestedId(item.payload?.params, 'product', '_id')
    return productId ? siteProductDetailPath(slug, productId) : null
  }

  if (screen === 'PurchasedDomains') {
    return siteSettingsPath(slug, 'domains')
  }

  if (screen === 'OrderDetails') {
    const orderId = getParamId(item.payload?.params, 'orderId')
    return orderId ? siteOrderDetailPath(slug, orderId) : null
  }

  if (screen === 'ManageProductReviews') {
    const productId = getParamId(item.payload?.params, 'productId')
    return productId ? siteProductReviewsPath(slug, productId) : null
  }

  return null
}

function getParamId(params: unknown, key: string): string | null {
  if (!params || typeof params !== 'object') return null
  const value = (params as Record<string, unknown>)[key]
  return typeof value === 'string' && value ? value : null
}

function getNestedId(params: unknown, objectKey: string, idKey: string): string | null {
  if (!params || typeof params !== 'object') return null
  const nested = (params as Record<string, unknown>)[objectKey]
  if (!nested || typeof nested !== 'object') return null
  const id = (nested as Record<string, unknown>)[idKey]
  return typeof id === 'string' && id ? id : null
}

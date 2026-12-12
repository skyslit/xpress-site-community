import { storeNavSegment, type DashboardSection } from '@/features/sites/dashboard/config/nav-config'
import type { PolicyDocumentId } from '@/features/sites/lib/trade-policies'
import type { CouponListFilter } from '@/features/sites/lib/discount-coupons'
import type {
  CustomScriptPlacement,
  SiteIntegrationKey,
} from '@/features/sites/lib/site-integrations'

export const PATHS = {
  root: '/',
  login: '/login',
  forbidden: '/403',
  notFound: '/404',
  sites: '/sites',
  create: '/create',
  createCallback: '/create/callback',
  createSetup: '/create/setup',
  previewTarget: '/preview-target/:key',
  invite: '/invite/:token',
  cropper: '/cropper',
  plans: '/plans',
  domainCart: '/domain-cart',
  formBuilder: '/form-builder',
  publicForm: '/forms/:formId',
  oauthConsent: '/oauth/consent',
} as const

export const invitePath = (token: string) =>
  `/invite/${encodeURIComponent(token)}`

export const previewTargetPath = (key: string) => `/preview-target/${encodeURIComponent(key)}`

export const REDIRECT_PARAM = 'next'
export const INVITE_EMAIL_PARAM = 'inviteEmail'
export const INVITE_SITE_PARAM = 'inviteSite'

/** Slugs that collide with fixed app routes and must not be treated as site paths. */
export const RESERVED_SLUGS = new Set([
  'dashboard',
  'sites',
  'login',
  '403',
  '404',
  'create',
  'preview-target',
  'invite',
  'cropper',
  'plans',
  'domain-cart',
  'form-builder',
  'forms',
  'oauth',
])

export const sitePath = (slug: string) => `/${slug}`

/** Builds a site dashboard URL. The store home stays at `/{slug}`. */
export const siteDashboardPath = (slug: string, section: DashboardSection = 'dashboard') => {
  const segment = storeNavSegment(section)
  return segment ? `/${slug}/${segment}` : sitePath(slug)
}

/** Builds a site products URL. List stays at `/{slug}/products`. */
export const siteProductsPath = (slug: string, subpath?: string) => {
  const base = siteDashboardPath(slug, 'products')
  return subpath ? `${base}/${subpath}` : base
}

/** Builds a product edit URL at `/{slug}/products/{productId}/edit`. */
export const siteProductEditPath = (slug: string, productId: string, unpublished = false) => {
  const base = siteProductsPath(slug, `${productId}/edit`)
  return unpublished ? `${base}?unpublished=true` : base
}

/** Builds a product detail URL; pass unpublished=true for draft products. */
export const siteProductDetailPath = (
  slug: string,
  productId: string,
  unpublished = false,
) => {
  const base = siteProductsPath(slug, productId)
  return unpublished ? `${base}?unpublished=true` : base
}

export const siteUnpublishedProductsPath = (slug: string) =>
  siteProductsPath(slug, 'unpublished')

/** Builds a product import URL at `/{slug}/products/import`. */
export const siteProductsImportPath = (slug: string) => siteProductsPath(slug, 'import')

/** Builds a site categories URL. List stays at `/{slug}/categories`. */
export const siteCategoriesPath = (slug: string, subpath?: string) => {
  const base = siteDashboardPath(slug, 'categories')
  return subpath ? `${base}/${subpath}` : base
}

/** Builds linked variants management URL at `/{slug}/products/{productId}/variants`. */
export const siteProductVariantsPath = (slug: string, productId: string) =>
  siteProductsPath(slug, `${productId}/variants`)

/** Builds product reviews management URL at `/{slug}/products/{productId}/reviews`. */
export const siteProductReviewsPath = (slug: string, productId: string) =>
  siteProductsPath(slug, `${productId}/reviews`)

/** Builds product combo offers URL at `/{slug}/products/{productId}/combo-offers`. */
export const siteProductComboOffersPath = (slug: string, productId: string) =>
  siteProductsPath(slug, `${productId}/combo-offers`)

export type SettingsSubpath =
  | ''
  | 'payment-methods'
  | `payment-methods/${string}`
  | 'discount-coupons'
  | 'discount-coupons/new'
  | `discount-coupons/${string}`
  | `discount-coupons/${string}/edit`
  | 'shipping-delivery'
  | 'shipping-delivery/domestic/new'
  | `shipping-delivery/domestic/${string}`
  | 'shipping-delivery/international'
  | 'domains'
  | 'tax-gst'
  | 'returns-policies'
  | `returns-policies/${PolicyDocumentId}`
  | 'collections'
  | 'collections/new'
  | `collections/${string}`
  | `collections/${string}/products`
  | 'integrations'
  | `integrations/${SiteIntegrationKey}`
  | `integrations/custom-script/${CustomScriptPlacement}`
  | 'integrations/meta-cm/sync-logs'
  | 'integrations/gmc/sync-logs'
  | 'tips-tutorials'
  | 'my-profile'
  | 'team'
  | 'api-keys'
  | 'audit-logs'
  | 'custom-templates'
  | 'store-maintenance'
  | 'account-deletion'

/** Builds a site settings URL. Hub stays at `/{slug}/settings`. */
export const siteSettingsPath = (slug: string, subpath: SettingsSubpath = '') => {
  const base = `/${slug}/settings`
  return subpath ? `${base}/${subpath}` : base
}

export type OffersSubpath =
  | ''
  | 'combos'
  | 'combos/new'
  | `combos/${string}`
  | `combos/${string}/edit`

/** Builds a site offers URL. Hub stays at `/{slug}/offers`. */
export const siteOffersPath = (slug: string, subpath: OffersSubpath = '') => {
  const base = siteDashboardPath(slug, 'offers')
  return subpath ? `${base}/${subpath}` : base
}

export type DesignSubpath =
  | ''
  | 'basic-info'
  | 'announcements'
  | 'favicon-seo'
  | 'branding'
  | 'product-settings'
  | 'checkout-settings'
  | 'address-contact'
  | 'social-links'
  | 'change-template'
  | 'edit-website'

/** Builds a site design URL. Hub stays at `/{slug}/design`. */
export const siteDesignPath = (slug: string, subpath: DesignSubpath = '') => {
  const base = `/${slug}/design`
  return subpath ? `${base}/${subpath}` : base
}

export type SocialSubpath = '' | 'settings' | `posts/${string}`

/** Builds a site social URL. Hub stays at `/{slug}/social`. */
export const siteSocialPath = (slug: string, subpath: SocialSubpath = '') => {
  const base = siteDashboardPath(slug, 'social')
  return subpath ? `${base}/${subpath}` : base
}

export const discountCouponsListPath = (
  slug: string,
  filter: CouponListFilter = 'all',
) => `${siteSettingsPath(slug, 'discount-coupons')}?filter=${filter}`

/** Builds an order detail URL at `/{slug}/orders/{orderId}`. */
export const siteOrderDetailPath = (slug: string, orderId: string) =>
  `${siteDashboardPath(slug, 'orders')}/${orderId}`

/** Builds the manual order creation URL at `/{slug}/orders/new`. */
export const siteNewOrderPath = (slug: string) => `${siteDashboardPath(slug, 'orders')}/new`

/** Builds an abandoned cart detail URL at `/{slug}/abandoned-carts/{cartId}`. */
export const siteAbandonedCartDetailPath = (slug: string, cartId: string) =>
  `${siteDashboardPath(slug, 'abandoned-carts')}/${cartId}`

/** Builds pending product reviews URL at `/{slug}/reviews`. */
export const sitePendingReviewsPath = (slug: string) => `${sitePath(slug)}/reviews`

/** Builds site analytics URL at `/{slug}/analytics` (optional query string, no leading `?`). */
export const siteAnalyticsPath = (slug: string, search?: string) => {
  const base = `${sitePath(slug)}/analytics`
  return search ? `${base}?${search}` : base
}

export const isSiteSlug = (slug: string | undefined): slug is string =>
  Boolean(slug && !RESERVED_SLUGS.has(slug))

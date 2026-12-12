export const queryKeys = {
  session: ['session'] as const,
  standaloneAuthStatus: ['auth', 'standalone-status'] as const,
  appConfig: ['app-config'] as const,
  legalTermsStatus: ['legal', 'terms-status'] as const,

  sites: {
    all: (userId: string) => ['sites', userId] as const,
    canCreate: (userId: string) => ['sites', userId, 'can-create'] as const,
    domainRenewalAlert: (siteId: string) =>
      ['sites', 'domain-renewal-alert', siteId] as const,
    purchasedDomains: (siteId: string) =>
      ['sites', 'purchased-domains', siteId] as const,
  },

  subscription: {
    state: (siteId: string) => ['subscription-state', siteId] as const,
  },

  paymentMethods: {
    all: (siteId: string) => ['payment-methods', siteId] as const,
    board: (siteId: string) => ['payment-methods', siteId, 'board'] as const,
  },

  deliverySettings: {
    all: (siteId: string) => ['delivery-settings', siteId] as const,
  },

  integrationStatus: {
    all: (siteId: string) => ['integration-status', siteId] as const,
  },

  checkoutSettings: {
    all: (siteId: string) => ['checkout-settings', siteId] as const,
  },

  temporarilyClosed: {
    all: (siteId: string) => ['temporarily-closed', siteId] as const,
  },

  productSettings: {
    all: (siteId: string) => ['product-settings', siteId] as const,
  },

  displaySettings: {
    all: (siteId: string) => ['display-settings', siteId] as const,
  },

  basicInfo: {
    all: (siteId: string) => ['basic-info', siteId] as const,
  },

  faviconSeo: {
    all: (siteId: string) => ['favicon-seo', siteId] as const,
  },

  addressContact: {
    all: (siteId: string) => ['address-contact', siteId] as const,
  },

  socialLinks: {
    all: (siteId: string) => ['social-links', siteId] as const,
  },

  announcements: {
    all: (siteId: string) => ['announcements', siteId] as const,
  },

  branding: {
    all: (siteId: string) => ['branding', siteId] as const,
  },

  template: {
    all: (siteId: string) => ['template', siteId] as const,
    list: (siteId: string, includePublic = false) =>
      ['templates', siteId, { includePublic }] as const,
  },

  entitlements: {
    catalog: ['entitlements', 'catalog'] as const,
  },

  builder: {
    pages: (siteId: string) => ['builder-pages', siteId] as const,
    page: (siteId: string, pageId: string) =>
      ['builder-page', siteId, pageId] as const,
    navbarFooter: (siteId: string) => ['builder-navbar-footer', siteId] as const,
    drafts: (siteId: string) => ['builder-drafts', siteId] as const,
  },

  taxSettings: {
    all: (siteId: string) => ['tax-settings', siteId] as const,
  },

  tradePolicies: {
    all: (siteId: string) => ['trade-policies', siteId] as const,
  },

  policyDocuments: {
    detail: (siteId: string, documentType: string) =>
      ['policy-document', siteId, documentType] as const,
  },

  whatsappNumber: {
    all: (siteId: string) => ['whatsapp-number', siteId] as const,
  },

  whatsappWidget: {
    all: (siteId: string) => ['whatsapp-widget', siteId] as const,
  },

  apiKeys: {
    all: (siteId: string) => ['api-keys', siteId] as const,
  },

  auditLogs: {
    all: (siteId: string) => ['audit-logs', siteId] as const,
    list: (siteId: string, query: object) => ['audit-logs', siteId, 'list', query] as const,
    filters: (siteId: string) => ['audit-logs', siteId, 'filters'] as const,
    resource: (siteId: string, resourceType: string, resourceId: string) =>
      ['audit-logs', siteId, 'resource', resourceType, resourceId] as const,
  },

  team: {
    all: (siteId: string) => ['team', siteId] as const,
    invitePreview: (token: string) => ['team', 'invite-preview', token] as const,
  },

  coupons: {
    all: (siteId: string) => ['coupons', siteId] as const,
    details: (siteId: string) => ['coupon', siteId] as const,
    detail: (siteId: string, couponId: string) =>
      ['coupon', siteId, couponId] as const,
    statsAll: (siteId: string) => ['coupon-stats', siteId] as const,
    stats: (siteId: string, couponId: string) =>
      ['coupon-stats', siteId, couponId] as const,
    categories: (siteId: string) => ['coupon-categories', siteId] as const,
    products: (siteId: string) => ['coupon-products', siteId] as const,
    productsByIds: (siteId: string, productIds: string[]) =>
      ['coupon-products-by-ids', siteId, ...productIds] as const,
  },

  storeOffers: {
    all: (siteId: string) => ['store-offers', siteId] as const,
    list: (
      siteId: string,
      page: number,
      limit: number,
      search: string,
      type?: string,
    ) => ['store-offers', siteId, 'list', page, limit, search, type ?? ''] as const,
    detail: (siteId: string, offerId: string) =>
      ['store-offers', siteId, offerId] as const,
    forProduct: (siteId: string, productId: string) =>
      ['store-offers', siteId, 'for-product', productId] as const,
  },

  collections: {
    all: (siteId: string) => ['collections', siteId] as const,
    list: (siteId: string, search = '', page = 1, limit = 50) =>
      ['collections', siteId, search, page, limit] as const,
    detail: (siteId: string, collectionId: string) =>
      ['collection', siteId, collectionId] as const,
    productsAll: (siteId: string, collectionId: string) =>
      ['collection-products', siteId, collectionId] as const,
    productsList: (
      siteId: string,
      collectionId: string,
      search = '',
      page = 1,
      limit = 100,
    ) => ['collection-products', siteId, collectionId, search, page, limit] as const,
  },

  categories: {
    all: (siteId: string) => ['categories', siteId] as const,
    list: (siteId: string, search = '', page = 1, limit = 50) =>
      ['categories', siteId, search, page, limit] as const,
    detail: (siteId: string, categoryId: string) =>
      ['category', siteId, categoryId] as const,
    byIds: (siteId: string, idsKey: string) =>
      ['categories-by-ids', siteId, idsKey] as const,
    productsAll: (siteId: string, categoryId: string) =>
      ['category-products', siteId, categoryId] as const,
    productsList: (
      siteId: string,
      categoryId: string,
      search = '',
      page = 1,
      limit = 1000,
    ) => ['category-products', siteId, categoryId, search, page, limit] as const,
  },

  siteFiles: {
    all: (siteId: string) => ['site-files', siteId] as const,
    list: (siteId: string) => ['site-files', siteId, 'list'] as const,
    crops: (siteId: string, fileId: string) =>
      ['site-files', siteId, 'crops', fileId] as const,
    stockPhotos: (siteId: string, query: string) =>
      ['site-files', siteId, 'stock-photos', query] as const,
  },

  siteMediaUsage: {
    all: (siteId: string) => ['site-media-usage', siteId] as const,
  },

  siteVideos: {
    all: (siteId: string) => ['site-videos', siteId] as const,
    list: (siteId: string) => ['site-videos', siteId, 'list'] as const,
  },

  integrations: {
    statuses: (siteId: string) => ['integration-statuses', siteId] as const,
    detail: (siteId: string, key: string) => ['integration', siteId, key] as const,
    metaBusinesses: (siteId: string) => ['meta-businesses', siteId] as const,
    metaCatalogs: (siteId: string, businessId: string) =>
      ['meta-catalogs', siteId, businessId] as const,
    googleMerchants: (siteId: string) => ['google-merchants', siteId] as const,
    syncLogs: (siteId: string, key: string) =>
      ['integration-sync-logs', siteId, key] as const,
    customScripts: (siteId: string) => ['custom-scripts', siteId] as const,
  },

  abandonedCarts: {
    list: (siteId: string, search: string, page: number, limit?: number) =>
      ['abandoned-carts-list', siteId, search, page, limit] as const,
    detail: (siteId: string, cartId: string) =>
      ['abandoned-cart', siteId, cartId] as const,
  },

  storeOrders: {
    all: (siteId: string) => ['store-orders', siteId] as const,
    counts: (siteId: string) => ['store-orders', siteId, 'counts'] as const,
    lists: (siteId: string) => ['store-orders-list', siteId] as const,
    list: (siteId: string, filter: string, search: string, page: number) =>
      ['store-orders-list', siteId, filter, search, page] as const,
    detail: (siteId: string, orderId: string) =>
      ['store-order', siteId, orderId] as const,
  },

  productReviews: {
    all: (siteId: string, productId: string) =>
      ['product-reviews', siteId, productId] as const,
    list: (siteId: string, productId: string, params: object) =>
      ['product-reviews', siteId, productId, params] as const,
    pendingAll: (siteId: string) => ['pending-product-reviews', siteId] as const,
    pendingList: (siteId: string, page: number) =>
      ['pending-product-reviews', siteId, page] as const,
  },

  storeSetup: {
    all: (siteId: string) => ['store-setup', siteId] as const,
  },

  products: {
    all: (siteId: string) => ['products', siteId] as const,
    list: (siteId: string, search = '', stockFilter = 'all', page = 1) =>
      ['products', siteId, search, stockFilter, page] as const,
    unpublishedAll: (siteId: string) => ['unpublished-products', siteId] as const,
    unpublishedList: (siteId: string, search = '', page = 1) =>
      ['unpublished-products', siteId, search, page] as const,
    catalogAll: (siteId: string) => ['catalog-products', siteId] as const,
    catalogList: (siteId: string, search = '', page = 1, limit = 50) =>
      ['catalog-products', siteId, search, page, limit] as const,
    byIds: (siteId: string, idsKey: string) =>
      ['catalog-products-by-ids', siteId, idsKey] as const,
    usedOptionTitles: (siteId: string) =>
      ['products', siteId, 'used-option-titles'] as const,
    detail: (siteId: string, productId: string, unpublished = false) =>
      ['product', siteId, productId, unpublished ? 'unpublished' : 'published'] as const,
    detailAll: (siteId: string, productId: string) =>
      ['product', siteId, productId] as const,
    linkedOptions: (siteId: string, productId: string, linkedOptionsCollectionId = '') =>
      ['product-linked-options', siteId, productId, linkedOptionsCollectionId] as const,
    digitalAssets: (siteId: string, productId: string) =>
      ['product-digital-assets', siteId, productId] as const,
    whoViewed: (siteId: string, productId: string, metric: string) =>
      ['product-who-viewed', siteId, productId, metric] as const,
    importActive: (siteId: string) =>
      ['products', siteId, 'import', 'active'] as const,
    importJob: (siteId: string, jobId: string) =>
      ['products', siteId, 'import', 'job', jobId] as const,
  },

  orderStatistics: {
    list: (siteId: string, rangeKey: string) =>
      ['order-statistics', siteId, rangeKey] as const,
  },

  savedCustomers: {
    all: (siteId: string) => ['saved-customers', siteId] as const,
  },

  savedBoxes: {
    all: (siteId: string) => ['saved-boxes', siteId] as const,
  },

  inAppSaleProducts: {
    all: (siteId: string) => ['in-app-sale-products', siteId] as const,
  },

  shiprocket: {
    pickupAddresses: (siteId: string) =>
      ['shiprocket-pickup-addresses', siteId] as const,
    accountStatus: (siteId: string, pickupLocationId: number) =>
      ['shiprocket-account-status', siteId, pickupLocationId] as const,
  },

  siteAnalytics: {
    list: (siteId: string, rangeKey: string) =>
      ['site-analytics', siteId, rangeKey] as const,
  },

  notifications: {
    list: (siteId: string) => ['notifications', siteId, 'list'] as const,
    lastChecked: (siteId: string) => ['notifications', siteId, 'last-checked'] as const,
  },

  instagram: {
    profile: (siteId: string) => ['instagram', siteId, 'profile'] as const,
    stories: (siteId: string, profileId: string) =>
      ['instagram', siteId, profileId, 'stories'] as const,
    media: (siteId: string, profileId: string) =>
      ['instagram', siteId, profileId, 'media'] as const,
    trackers: (siteId: string, profileId: string) =>
      ['instagram', siteId, profileId, 'trackers'] as const,
    insights: (siteId: string, profileId: string, postId: string) =>
      ['instagram', siteId, profileId, 'insights', postId] as const,
    tracker: (siteId: string, profileId: string, postId: string) =>
      ['instagram', siteId, profileId, 'tracker', postId] as const,
    linkedProducts: (siteId: string, productIdsKey: string) =>
      ['instagram', siteId, 'linked-products', productIdsKey] as const,
    catalogProducts: (siteId: string, search: string) =>
      ['instagram', siteId, 'catalog-products', search] as const,
  },

  socialSettings: {
    all: (siteId: string) => ['social-settings', siteId] as const,
    defaults: (siteId: string) => ['social-settings', siteId, 'defaults'] as const,
  },
}

/**
 * Maps write routes to what they change. Keys are "METHOD /full/route/pattern" as Express reports
 * it (req.baseUrl + req.route.path). Writes on routes missing here are still logged: the resource
 * type comes from the path and the action from the HTTP method (see describeRoute).
 */

export type AuditRule = {
  resourceType: string
  action: string
  /** Fixed resourceId, for singletons such as a settings section. */
  resourceId?: string
  /** Fixed label, for singletons. */
  label?: string
  /** Where to read the resource id: a route param, or a body/query field. */
  idFrom?: { param?: string; field?: string }
  /** Not a change worth recording (reads over POST, previews, validation). */
  skip?: true
}

const S = '/api/sites/v1'
const ST = `${S}/store`
const API = '/api/v1'

const rules: Record<string, AuditRule> = {}

function add(methods: string, path: string, rule: AuditRule) {
  for (const method of methods.split(',')) rules[`${method} ${path}`] = rule
}
const skip = (methods: string, path: string) => add(methods, path, { resourceType: '', action: '', skip: true })

// ---- Not changes ----
skip('POST', `${ST}/products/by-ids`)
skip('POST', `${ST}/manage/products/export`)
skip('POST', `${ST}/manage/products/import/validate`)
skip('POST', `${ST}/manage/products/import/validate-rows`)
skip('POST', `${S}/builder/pages/preview`)
skip('POST', `${S}/builder/pages/preview/open`)
skip('POST', `${S}/videos/upload-url`)
skip('POST', `${S}/sync-subscription`)
skip('POST', '/api/notifications/last-user-checked')
skip('POST', '/api/templates/v1/preview')
skip('POST,DELETE', '/api/templates/v1/preview-file')

// ---- Settings sections (one record type, the section is the resource id) ----
const settings: Array<[string, string, string]> = [
  ['PUT', `${S}/address-contact`, 'Address and contact'],
  ['PUT', `${S}/announcements`, 'Announcements'],
  ['PUT', `${S}/basic-info`, 'Basic info'],
  ['PUT', `${S}/branding`, 'Branding'],
  ['PUT', `${S}/call-button`, 'Call button'],
  ['PUT', `${S}/custom-scripts`, 'Custom scripts'],
  ['PUT', `${S}/favicon-seo`, 'Favicon and SEO'],
  ['PUT', `${S}/social-links`, 'Social links'],
  ['PUT', `${S}/live-status`, 'Site live status'],
  ['PUT', `${S}/template`, 'Site template'],
  ['PUT', `${S}/whatsapp-widget`, 'WhatsApp widget'],
  ['POST', `${S}/welcome-email`, 'Welcome email'],
  ['PATCH', `${S}/setup`, 'Site setup'],
  ['PUT', `${S}/domains/slug`, 'Site address'],
  ['PUT', `${ST}/checkout-settings`, 'Checkout settings'],
  ['PUT', `${ST}/delivery-options`, 'Delivery options'],
  ['PUT', `${ST}/display-settings`, 'Display settings'],
  ['PUT', `${ST}/international-option`, 'International shipping'],
  ['PUT', `${ST}/payment-methods`, 'Payment methods'],
  ['POST', `${ST}/razorpay-credentials`, 'Razorpay credentials'],
  ['POST', `${ST}/upi-credentials`, 'UPI credentials'],
  ['PUT', `${ST}/policy-documents`, 'Policy documents'],
  ['PUT', `${ST}/product-settings`, 'Product settings'],
  ['PUT', `${ST}/social-settings`, 'Social settings'],
  ['PUT', `${ST}/store-address`, 'Store address'],
  ['PUT', `${ST}/tax-settings`, 'Tax settings'],
  ['PUT', `${ST}/temporarily-closed`, 'Temporarily closed'],
  ['PUT', `${ST}/trade-policies`, 'Trade policies'],
  ['PUT', `${ST}/whatsapp`, 'WhatsApp notifications'],
  ['POST', `${ST}/customer-details`, 'Customer details at checkout'],
]
for (const [method, path, label] of settings) {
  add(method, path, {
    resourceType: 'settings',
    action: 'updated',
    resourceId: path.split('/').pop(),
    label,
  })
}

// ---- Site ----
add('PUT', S, { resourceType: 'site', action: 'updated' })
add('DELETE', S, { resourceType: 'site', action: 'deleted' })
add('POST', `${S}/soft-delete`, { resourceType: 'site', action: 'deleted' })
add('POST', `${S}/store`, { resourceType: 'site', action: 'store_enabled' })
add('POST', `${S}/cancel-subscription`, { resourceType: 'subscription', action: 'cancelled' })

// ---- API keys and team ----
add('POST', `${S}/api-keys`, { resourceType: 'api_key', action: 'created' })
add('DELETE', `${S}/api-keys/:id`, { resourceType: 'api_key', action: 'revoked' })
add('POST', `${S}/invitations`, { resourceType: 'team_invitation', action: 'created' })
add('PATCH', `${S}/invitations/:id`, { resourceType: 'team_invitation', action: 'updated' })
add('DELETE', `${S}/invitations/:id`, { resourceType: 'team_invitation', action: 'deleted' })
add('POST', `${S}/invitations/:id/resend`, { resourceType: 'team_invitation', action: 'resent' })
add('POST', `${S}/invitations/accept`, { resourceType: 'team_invitation', action: 'accepted' })
add('PATCH', `${S}/members/:userId`, { resourceType: 'team_member', action: 'updated' })
add('DELETE', `${S}/members/:userId`, { resourceType: 'team_member', action: 'removed' })

// ---- Pages and navigation ----
add('POST', `${S}/builder/pages`, { resourceType: 'page', action: 'created' })
add('PUT', `${S}/builder/pages/:pageId`, { resourceType: 'page', action: 'updated' })
add('DELETE', `${S}/builder/pages/:pageId`, { resourceType: 'page', action: 'deleted' })
add('POST', `${S}/builder/pages/discard`, { resourceType: 'page', action: 'changes_discarded' })
add('POST', `${S}/builder/pages/publish`, { resourceType: 'page', action: 'published' })
add('PUT', `${S}/builder/navbar-footer`, { resourceType: 'navigation', action: 'updated', resourceId: 'navbar-footer', label: 'Menu and footer' })

// ---- Domains, files, videos, forms ----
add('POST', `${S}/domains/add`, { resourceType: 'domain', action: 'added', idFrom: { field: 'domain' } })
add('POST', `${S}/domains/delete`, { resourceType: 'domain', action: 'removed', idFrom: { field: 'domain' } })
add('POST', `${S}/domains/verify`, { resourceType: 'domain', action: 'verified', idFrom: { field: 'domain' } })
add('POST', `${S}/files`, { resourceType: 'file', action: 'uploaded' })
add('DELETE', `${S}/files`, { resourceType: 'file', action: 'deleted' })
add('POST', `${S}/files/delete`, { resourceType: 'file', action: 'deleted' })
add('POST', `${S}/videos/:videoId/complete`, { resourceType: 'video', action: 'uploaded' })
add('DELETE', `${S}/videos/:videoId`, { resourceType: 'video', action: 'deleted' })
add('POST', `${S}/form-builder/forms`, { resourceType: 'form', action: 'created' })
add('PUT', `${S}/form-builder/forms/:id`, { resourceType: 'form', action: 'updated' })
add('DELETE', `${S}/form-builder/forms/:id`, { resourceType: 'form', action: 'deleted' })

// ---- Integrations ----
for (const name of [
  'google-analytics', 'google-merchant-center', 'google-search-console', 'google-tag-manager',
  'meta-commerce-manager', 'meta-pixel', 'microsoft-clarity', 'tawk-to', 'whatsapp',
]) {
  add('PUT', `${S}/integrations/${name}`, { resourceType: 'integration', action: 'updated', resourceId: name })
  add('DELETE', `${S}/integrations/${name}`, { resourceType: 'integration', action: 'disconnected', resourceId: name })
}
add('POST', `${ST}/integrations/:integrationType/:integrationId/disconnect`, { resourceType: 'integration', action: 'disconnected', idFrom: { param: 'integrationType' } })
add('POST', `${ST}/integrations/shipment/:integrationId/book`, { resourceType: 'shipment', action: 'booked', idFrom: { field: 'orderId' } })
add('POST', '/api/instagram/disconnect', { resourceType: 'integration', action: 'disconnected', resourceId: 'instagram' })
add('POST', `${ST}/saved-boxes`, { resourceType: 'saved_box', action: 'created' })

// ---- Products ----
add('POST', `${ST}/manage/products`, { resourceType: 'product', action: 'created' })
add('PUT', `${ST}/manage/products`, { resourceType: 'product', action: 'updated', idFrom: { field: 'productId' } })
add('DELETE', `${ST}/manage/products`, { resourceType: 'product', action: 'deleted', idFrom: { field: 'productId' } })
add('PUT', `${ST}/manage/products/update-slug`, { resourceType: 'product', action: 'updated', idFrom: { field: 'productId' } })
add('POST', `${ST}/manage/products/duplicate`, { resourceType: 'product', action: 'duplicated', idFrom: { field: 'productId' } })
add('POST', `${ST}/manage/products/import`, { resourceType: 'product', action: 'imported' })
add('POST', `${ST}/manage/products/unpublished/publish`, { resourceType: 'product', action: 'published', idFrom: { field: 'productId' } })
add('PUT', `${ST}/manage/products/:productId/digital-asset`, { resourceType: 'product', action: 'digital_file_updated' })
for (const [method, suffix] of [
  ['PUT', ''], ['DELETE', ''], ['POST', '/create-variant'], ['DELETE', '/delete-variant'],
  ['PATCH', '/update-mapping'], ['PUT', '/update-option'],
]) {
  add(method, `${ST}/manage/products/:productId/linked-options${suffix}`, { resourceType: 'product', action: 'variants_updated' })
}
const REVIEW = `${ST}/manage/products/:productId/reviews`
add('POST', REVIEW, { resourceType: 'product_review', action: 'created' })
add('PATCH', `${REVIEW}/:reviewId`, { resourceType: 'product_review', action: 'updated', idFrom: { param: 'reviewId' } })
add('DELETE', `${REVIEW}/:reviewId`, { resourceType: 'product_review', action: 'deleted', idFrom: { param: 'reviewId' } })
add('PUT,DELETE', `${REVIEW}/:reviewId/photos`, { resourceType: 'product_review', action: 'updated', idFrom: { param: 'reviewId' } })
add('PATCH', `${REVIEW}/:reviewId/status`, { resourceType: 'product_review', action: 'status_changed', idFrom: { param: 'reviewId' } })

// ---- Categories and collections ----
for (const [type, base, idParam] of [
  ['category', `${ST}/categories`, 'categoryId'],
  ['collection', `${ST}/collections`, 'collectionId'],
] as const) {
  add('POST', base, { resourceType: type, action: 'created' })
  add('PATCH', `${base}/:${idParam}`, { resourceType: type, action: 'updated' })
  add('DELETE', `${base}/:${idParam}`, { resourceType: type, action: 'deleted' })
  add('POST', `${base}/:${idParam}/products`, { resourceType: type, action: 'product_added' })
  add('DELETE', `${base}/:${idParam}/products/:productId`, { resourceType: type, action: 'product_removed' })
}
add('PUT', `${ST}/category-products/sync`, { resourceType: 'category', action: 'products_updated', idFrom: { field: 'categoryId' } })

// ---- Coupons, offers, orders ----
add('POST', `${ST}/coupons`, { resourceType: 'coupon', action: 'created' })
add('PATCH', `${ST}/coupons/:couponId`, { resourceType: 'coupon', action: 'updated' })
add('DELETE', `${ST}/coupons/:couponId`, { resourceType: 'coupon', action: 'deleted' })
add('POST', `${ST}/offers`, { resourceType: 'offer', action: 'created' })
add('PATCH', `${ST}/offers/:offerId`, { resourceType: 'offer', action: 'updated' })
add('DELETE', `${ST}/offers/:offerId`, { resourceType: 'offer', action: 'deleted' })
add('PATCH', `${ST}/offers/:offerId/status`, { resourceType: 'offer', action: 'status_changed' })
add('PUT', `${ST}/orders/:orderId/update-status`, { resourceType: 'order', action: 'status_changed' })
add('PATCH', `${ST}/orders/:orderId`, { resourceType: 'order', action: 'tracking_updated' })
add('POST', `${ST}/orders/:orderId/reject-cancellation`, { resourceType: 'order', action: 'cancellation_rejected' })
add('DELETE', `${ST}/orders/:orderId`, { resourceType: 'order', action: 'deleted' })

// ---- Public API (API keys) ----
add('POST', `${API}/products`, { resourceType: 'product', action: 'created' })
add('PATCH', `${API}/products/:productId`, { resourceType: 'product', action: 'updated' })
add('DELETE', `${API}/products/:productId`, { resourceType: 'product', action: 'deleted' })
add('POST', `${API}/categories`, { resourceType: 'category', action: 'created' })
add('PATCH', `${API}/categories/:categoryId`, { resourceType: 'category', action: 'updated' })
add('DELETE', `${API}/categories/:categoryId`, { resourceType: 'category', action: 'deleted' })
add('PUT', `${API}/categories/:categoryId/products/:productId`, { resourceType: 'category', action: 'product_added' })
add('DELETE', `${API}/categories/:categoryId/products/:productId`, { resourceType: 'category', action: 'product_removed' })
add('PATCH', `${API}/orders/:orderId`, { resourceType: 'order', action: 'updated' })

const METHOD_ACTIONS: Record<string, string> = {
  POST: 'created',
  PUT: 'updated',
  PATCH: 'updated',
  DELETE: 'deleted',
}

const IGNORED_SEGMENTS = new Set(['api', 'v1', 'sites', 'store', 'manage', 'builder', 'integrations'])

/** Fallback for unmapped routes: the last fixed path segment, in snake_case, singular. */
function deriveResourceType(path: string): string {
  const segments = path
    .split('/')
    .filter((segment) => segment && !segment.startsWith(':') && !IGNORED_SEGMENTS.has(segment))
  const last = segments.pop() ?? 'site'
  const snake = last.replace(/-/g, '_')
  if (snake.endsWith('ies')) return `${snake.slice(0, -3)}y`
  if (snake.endsWith('s') && !snake.endsWith('ss') && !snake.endsWith('settings')) return snake.slice(0, -1)
  return snake
}

export function normalizeRoutePath(path: string): string {
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
}

export function describeRoute(method: string, routePath: string): AuditRule {
  const path = normalizeRoutePath(routePath)
  return (
    rules[`${method} ${path}`] ?? {
      resourceType: deriveResourceType(path),
      action: METHOD_ACTIONS[method] ?? 'updated',
    }
  )
}

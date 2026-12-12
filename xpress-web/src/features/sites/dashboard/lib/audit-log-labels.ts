import type { AuditActor, AuditFilterActor, AuditLog } from '@/features/sites/api/audit-logs.schemas'

/** Names for resource types recorded by the API server (services/audit-logs/rules.ts). */
const RESOURCE_LABELS: Record<string, string> = {
  api_key: 'API key',
  category: 'Category',
  collection: 'Collection',
  coupon: 'Coupon',
  domain: 'Domain',
  file: 'File',
  form: 'Form',
  integration: 'Integration',
  navigation: 'Menu',
  offer: 'Offer',
  order: 'Order',
  page: 'Page',
  product: 'Product',
  product_review: 'Product review',
  saved_box: 'Saved box',
  settings: 'Settings',
  shipment: 'Shipment',
  site: 'Site',
  subscription: 'Subscription',
  team_invitation: 'Team invitation',
  team_member: 'Team member',
  video: 'Video',
}

const sentenceCase = (value: string) => {
  const words = value.replace(/[_-]+/g, ' ').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : value
}

export const resourceTypeLabel = (type: string) => RESOURCE_LABELS[type] ?? sentenceCase(type)

/** How each action reads in a sentence, given the resource noun in lower case. */
const ACTION_PHRASES: Record<string, (noun: string) => string> = {
  created: (noun) => `Created ${noun}`,
  updated: (noun) => `Updated ${noun}`,
  deleted: (noun) => `Deleted ${noun}`,
  removed: (noun) => `Removed ${noun}`,
  added: (noun) => `Added ${noun}`,
  revoked: (noun) => `Revoked ${noun}`,
  uploaded: (noun) => `Uploaded ${noun}`,
  published: (noun) => `Published ${noun}`,
  duplicated: (noun) => `Duplicated ${noun}`,
  imported: () => 'Imported products',
  verified: (noun) => `Verified ${noun}`,
  disconnected: (noun) => `Disconnected ${noun}`,
  booked: (noun) => `Booked ${noun}`,
  cancelled: (noun) => `Cancelled ${noun}`,
  resent: (noun) => `Resent ${noun}`,
  accepted: (noun) => `Accepted ${noun}`,
  status_changed: (noun) => `Changed ${noun} status`,
  tracking_updated: () => 'Updated order tracking',
  cancellation_rejected: () => 'Rejected order cancellation',
  product_added: (noun) => `Added a product to ${noun}`,
  product_removed: (noun) => `Removed a product from ${noun}`,
  products_updated: (noun) => `Updated products in ${noun}`,
  variants_updated: () => 'Updated product variants',
  digital_file_updated: () => 'Updated digital file',
  changes_discarded: () => 'Discarded page changes',
  store_enabled: () => 'Enabled the store',
}

export const actionLabel = (action: string) => sentenceCase(action)

export const describeAuditLog = (log: Pick<AuditLog, 'action' | 'resourceType'>) => {
  const noun = resourceTypeLabel(log.resourceType)
  const phrase = ACTION_PHRASES[log.action]
  return phrase ? phrase(noun === 'API key' ? noun : noun.toLowerCase()) : `${sentenceCase(log.action)} ${noun.toLowerCase()}`
}

const apiKeyName = (apiKey: { description: string | null; keyPreview: string | null }) =>
  apiKey.description || (apiKey.keyPreview ? `${apiKey.keyPreview}…` : 'API key')

export const actorLabel = (actor: AuditActor | AuditFilterActor) => {
  if (actor.type === 'api_key') return `API key · ${apiKeyName(actor.apiKey)}`
  return actor.name || actor.email || 'Unknown user'
}

export const actorSecondaryLabel = (actor: AuditActor | AuditFilterActor) => {
  if (actor.type === 'api_key') return actor.apiKey.revoked ? 'Revoked key' : null
  return actor.name && actor.email ? actor.email : null
}

const DETAIL_LABELS: Record<string, string> = {
  paymentStatus: 'Payment',
  trackingId: 'Tracking ID',
  stockCount: 'Stock',
  inStock: 'In stock',
  compareAtPrice: 'Compare-at price',
  originalPrice: 'Original price',
  isFeatured: 'Featured',
  isLive: 'Live',
}

export const detailLabel = (key: string) =>
  DETAIL_LABELS[key] ?? sentenceCase(key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())

export const detailValue = (value: unknown): string => {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.map(detailValue).join(', ')
  return String(value)
}

/** Shown fields: ids already shown as the resource are left out. */
export const visibleDetails = (log: AuditLog) =>
  Object.entries(log.details).filter(([, value]) => value !== log.resourceId)

import type { LucideIcon } from 'lucide-react'
import { Code2Icon } from 'lucide-react'

import googleAnalyticsIcon from '@/assets/icons/integrations/google-analytics.svg'
import googleMerchantCenterIcon from '@/assets/icons/integrations/google-merchant-center.svg'
import googleSearchConsoleIcon from '@/assets/icons/integrations/google-search-console.svg'
import googleTagManagerIcon from '@/assets/icons/integrations/google-tag-manager.svg'
import metaCommerceManagerIcon from '@/assets/icons/integrations/meta-commerce-manager.svg'
import metaIcon from '@/assets/icons/integrations/meta.svg'
import microsoftClarityIcon from '@/assets/icons/integrations/microsoft-clarity.png'
import tawkToIcon from '@/assets/icons/integrations/tawk-to.png'

export type SiteIntegrationKey =
  | 'ga'
  | 'ms-cr'
  | 'gtm'
  | 'meta'
  | 'meta-cm'
  | 'gmc'
  | 'gsc'
  | 'tawk'

export const SITE_INTEGRATION_KEYS: SiteIntegrationKey[] = [
  'ga',
  'ms-cr',
  'gtm',
  'meta',
  'meta-cm',
  'gmc',
  'gsc',
  'tawk',
]

export const isSiteIntegrationKey = (value: string | undefined): value is SiteIntegrationKey =>
  Boolean(value && SITE_INTEGRATION_KEYS.includes(value as SiteIntegrationKey))

export type CustomScriptPlacement = 'head' | 'body'

export const isCustomScriptPlacement = (
  value: string | undefined,
): value is CustomScriptPlacement => value === 'head' || value === 'body'

export type IntegrationFieldDef = {
  id: string
  label: string
  helper: string
  placeholder: string
  /** When connected, use a masked keep-blank placeholder */
  connectedPlaceholder?: string
  inputMode?: 'text' | 'numeric'
  autoCapitalize?: 'none' | 'characters'
}

export type IntegrationMeta = {
  key: SiteIntegrationKey
  title: string
  description: string
  icon: string
  kind: 'id' | 'oauth'
  fields: IntegrationFieldDef[]
  oauthProvider?: 'meta' | 'google'
  oauthLabel?: string
  oauthHelper?: string
}

export const INTEGRATION_META: Record<SiteIntegrationKey, IntegrationMeta> = {
  ga: {
    key: 'ga',
    title: 'Google Analytics 4',
    description: 'Track site traffic and conversion events with GA4.',
    icon: googleAnalyticsIcon,
    kind: 'id',
    fields: [
      {
        id: 'measurementId',
        label: 'Measurement ID',
        helper:
          'Find your Measurement ID in Google Analytics → Settings → Property.',
        placeholder: 'G-XXXXXXXXXX',
        autoCapitalize: 'characters',
      },
    ],
  },
  'ms-cr': {
    key: 'ms-cr',
    title: 'Microsoft Clarity',
    description: 'Session recordings and heatmaps for your storefront.',
    icon: microsoftClarityIcon,
    kind: 'id',
    fields: [
      {
        id: 'projectId',
        label: 'Project ID',
        helper: 'Find your Project ID in Microsoft Clarity → Settings → Setup.',
        placeholder: 'Enter Project ID',
      },
    ],
  },
  gtm: {
    key: 'gtm',
    title: 'Google Tag Manager',
    description: 'Manage marketing tags from one container.',
    icon: googleTagManagerIcon,
    kind: 'id',
    fields: [
      {
        id: 'containerId',
        label: 'Container ID',
        helper: 'Format: GTM-XXXXXXX (from your Tag Manager container).',
        placeholder: 'GTM-XXXXXXX',
        autoCapitalize: 'characters',
      },
    ],
  },
  meta: {
    key: 'meta',
    title: 'Meta Pixel',
    description: 'Measure ads and optimize Meta campaigns.',
    icon: metaIcon,
    kind: 'id',
    fields: [
      {
        id: 'pixelId',
        label: 'Pixel ID',
        helper: 'Your Meta Pixel ID (numeric ID from Events Manager).',
        placeholder: 'Pixel ID',
        inputMode: 'numeric',
      },
    ],
  },
  'meta-cm': {
    key: 'meta-cm',
    title: 'Meta Commerce Manager',
    description: 'Sync your catalog to Meta for shops and ads.',
    icon: metaCommerceManagerIcon,
    kind: 'oauth',
    fields: [],
    oauthProvider: 'meta',
    oauthLabel: 'Connect with Meta',
    oauthHelper:
      'Sign in with Facebook to link your Meta Commerce Manager catalog to this site.',
  },
  gmc: {
    key: 'gmc',
    title: 'Google Merchant Center',
    description: 'List products on Google Shopping and free listings.',
    icon: googleMerchantCenterIcon,
    kind: 'oauth',
    fields: [],
    oauthProvider: 'google',
    oauthLabel: 'Connect with Google',
    oauthHelper:
      'Sign in with Google to link your Google Merchant Center account to this site.',
  },
  gsc: {
    key: 'gsc',
    title: 'Google Search Console',
    description: 'Verify ownership and monitor search performance.',
    icon: googleSearchConsoleIcon,
    kind: 'id',
    fields: [
      {
        id: 'verificationToken',
        label: 'Verification token',
        helper:
          'Content value from the HTML tag verification method (or verification meta tag). In Search Console, add a property whose URL matches the site you publish on Xpress.',
        placeholder: 'Verification token',
        connectedPlaceholder: '••••••• (leave blank to keep saved)',
      },
    ],
  },
  tawk: {
    key: 'tawk',
    title: 'Tawk.to',
    description: 'Live chat widget for your published site.',
    icon: tawkToIcon,
    kind: 'id',
    fields: [
      {
        id: 'propertyId',
        label: 'Property ID',
        helper:
          'From Tawk.to Administration → Property Settings, or the first segment in embed.tawk.to/…/….',
        placeholder: 'Property ID',
      },
      {
        id: 'widgetId',
        label: 'Widget ID',
        helper:
          'The second segment in the embed URL after the property ID.',
        placeholder: 'Widget ID',
      },
    ],
  },
}

export type CustomScriptBrowseItem = {
  id: 'custom-script-head' | 'custom-script-body'
  placement: CustomScriptPlacement
  label: string
  description: string
  icon: LucideIcon
}

export const CUSTOM_SCRIPT_BROWSE_ITEMS: CustomScriptBrowseItem[] = [
  {
    id: 'custom-script-head',
    placement: 'head',
    label: 'Custom <head> script',
    description: 'Inject scripts into the document head',
    icon: Code2Icon,
  },
  {
    id: 'custom-script-body',
    placement: 'body',
    label: 'Custom <body> script',
    description: 'Inject scripts before the closing body tag',
    icon: Code2Icon,
  },
]

export type SyncLogStatus = 'success' | 'error' | 'pending'

export type IntegrationSyncLog = {
  id: string
  productTitle: string
  status: SyncLogStatus
  method: string
  targetLabel: string
  priceLabel: string
  timestampLabel: string
  errorMessage?: string
}

export type SyncStatus = 'active' | 'inactive'

export type IdIntegrationDraft = Record<string, string>

export const emptyIdDraft = (key: SiteIntegrationKey): IdIntegrationDraft => {
  const draft: IdIntegrationDraft = {}
  for (const field of INTEGRATION_META[key].fields) {
    draft[field.id] = ''
  }
  return draft
}

export const canConnectIdIntegration = (
  key: SiteIntegrationKey,
  draft: IdIntegrationDraft,
  isConnected: boolean,
): boolean => {
  const meta = INTEGRATION_META[key]
  if (meta.kind !== 'id') return false

  // Connected GSC may leave the token blank to keep the existing value.
  if (key === 'gsc' && isConnected) return true

  return meta.fields.every((field) => draft[field.id]?.trim().length > 0)
}

const toSyncStatus = (raw: string | null | undefined): SyncLogStatus => {
  const value = (raw || '').toLowerCase()
  if (value.includes('fail') || value.includes('error')) return 'error'
  if (value.includes('pend') || value.includes('queue')) return 'pending'
  return 'success'
}

const formatTimestamp = (value: unknown): string => {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString()
}

/** Map API sync-log rows into SyncLogCard props. */
export const mapApiSyncLog = (
  log: {
    id: string
    method?: string | null
    status?: string | null
    error?: string | null
    catalogueName?: string | null
    merchantName?: string | null
    createdAt?: unknown
    data?: unknown
  },
  kind: 'meta-cm' | 'gmc',
): IntegrationSyncLog => {
  const data = (log.data || {}) as Record<string, unknown>
  const productTitle =
    (typeof data.title === 'string' && data.title) ||
    (typeof data.id === 'string' && data.id) ||
    'Product'
  const priceLabel =
    (typeof data.price === 'string' && data.price) ||
    (typeof data.price === 'number' && String(data.price)) ||
    ''

  return {
    id: log.id,
    productTitle,
    status: toSyncStatus(log.status),
    method: log.method || 'Sync',
    targetLabel:
      kind === 'meta-cm'
        ? log.catalogueName || 'Catalogue'
        : log.merchantName || 'Merchant',
    priceLabel,
    timestampLabel: formatTimestamp(log.createdAt),
    errorMessage: log.error || undefined,
  }
}

export const buildIdPutBody = (
  key: SiteIntegrationKey,
  draft: IdIntegrationDraft,
):
  | { measurementId: string }
  | { projectId: string }
  | { containerId: string }
  | { pixelId: string }
  | { verificationToken?: string }
  | { propertyId: string; widgetId: string }
  | null => {
  switch (key) {
    case 'ga':
      return { measurementId: draft.measurementId.trim() }
    case 'ms-cr':
      return { projectId: draft.projectId.trim() }
    case 'gtm':
      return { containerId: draft.containerId.trim() }
    case 'meta':
      return { pixelId: draft.pixelId.trim() }
    case 'gsc': {
      const token = draft.verificationToken?.trim()
      return token ? { verificationToken: token } : {}
    }
    case 'tawk':
      return {
        propertyId: draft.propertyId.trim(),
        widgetId: draft.widgetId.trim(),
      }
    default:
      return null
  }
}

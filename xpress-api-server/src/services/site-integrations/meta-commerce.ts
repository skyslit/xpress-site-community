import { getDb } from '../../db'
import {
  CONNECTED_META_ACCOUNTS,
  META_SYNC_LOGS,
} from './schemas'

const GRAPH_API_VERSION = 'v25.0'
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`
const TYPE = 'meta-catalog'

function serviceError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status })
}

type SyncStatus = 'active' | 'inactive'

function toIntegration(account: Record<string, unknown>) {
  const syncStatus: SyncStatus = account.syncStatus === 'active' ? 'active' : 'inactive'
  const data = (account.data || {}) as Record<string, unknown>

  return {
    siteId: account.siteId,
    provider: 'meta_commerce_manager',
    isConnected: syncStatus === 'active',
    isMetaAccountConnected: true,
    facebookUserId: account.facebookUserId || null,
    name: data.name || null,
    email: data.email || null,
    selectedBusinessId: account.selectedBusinessId || null,
    selectedBusinessName: account.selectedBusinessName || null,
    selectedCatalogId: account.selectedCatalogId || null,
    selectedCatalogName: account.selectedCatalogName || null,
    syncStatus,
    syncUpdatedAt: account.syncUpdatedAt || null,
    createdAt: account.createdAt || null,
    refreshAt: account.refreshAt || null,
  }
}

async function getMetaAccessToken(siteId: string): Promise<string | null> {
  const account = await getDb().collection(CONNECTED_META_ACCOUNTS).findOne({
    siteId,
    type: TYPE,
    isActive: true,
  })
  const data = account?.data as { longLivedToken?: { access_token?: string } } | undefined
  return data?.longLivedToken?.access_token || null
}

export async function getMetaCommerceIntegration(siteId: string) {
  const account = await getDb().collection(CONNECTED_META_ACCOUNTS).findOne({
    siteId,
    type: TYPE,
    isActive: true,
  })
  if (!account) return null
  return toIntegration(account as Record<string, unknown>)
}

export async function putMetaCommerceSync(
  siteId: string,
  body: {
    syncStatus: SyncStatus
    selectedBusinessId?: string
    selectedBusinessName?: string
    selectedCatalogId?: string
    selectedCatalogName?: string
  },
) {
  const syncStatus = body.syncStatus
  const selectedBusinessId = (body.selectedBusinessId || '').trim()
  const selectedBusinessName = (body.selectedBusinessName || '').trim()
  const selectedCatalogId = (body.selectedCatalogId || '').trim()
  const selectedCatalogName = (body.selectedCatalogName || '').trim()

  if (syncStatus === 'active' && (!selectedBusinessId || !selectedCatalogId)) {
    throw serviceError('selectedBusinessId and selectedCatalogId are required to start sync')
  }

  const col = getDb().collection(CONNECTED_META_ACCOUNTS)
  const account = await col.findOne({ siteId, type: TYPE, isActive: true })
  if (!account) {
    throw serviceError('Meta account is not connected', 404)
  }

  const now = new Date()
  const $set: Record<string, unknown> = {
    syncStatus,
    syncUpdatedAt: now,
    updatedAt: now,
  }

  if (syncStatus === 'active') {
    $set.selectedBusinessId = selectedBusinessId
    $set.selectedBusinessName = selectedBusinessName || selectedBusinessId
    $set.selectedCatalogId = selectedCatalogId
    $set.selectedCatalogName = selectedCatalogName || selectedCatalogId
    $set.syncStartedAt = now
  }

  await col.updateOne({ _id: account._id }, { $set })
  const updated = await col.findOne({ _id: account._id })
  return toIntegration(updated as Record<string, unknown>)
}

export async function disconnectMetaCommerce(siteId: string) {
  await getDb().collection(CONNECTED_META_ACCOUNTS).updateOne(
    { siteId, type: TYPE },
    {
      $set: {
        isActive: false,
        syncStatus: 'inactive',
        syncUpdatedAt: new Date(),
        updatedAt: new Date(),
      },
    },
  )
}

export async function listMetaBusinesses(siteId: string) {
  const accessToken = await getMetaAccessToken(siteId)
  if (!accessToken) {
    throw serviceError('Meta account is not connected', 404)
  }

  const url = `${GRAPH_API_BASE}/me/businesses?fields=id,name&access_token=${encodeURIComponent(accessToken)}`
  const response = await fetch(url)
  const data = (await response.json()) as {
    error?: { message?: string }
    data?: Array<{ id: string; name?: string }>
  }

  if (data?.error) {
    throw serviceError(data.error.message || 'Failed to fetch business portfolios')
  }

  return (data?.data || []).map((business) => ({
    id: business.id,
    name: business.name || business.id,
  }))
}

export async function listMetaCatalogs(siteId: string, businessId: string) {
  const accessToken = await getMetaAccessToken(siteId)
  if (!accessToken) {
    throw serviceError('Meta account is not connected', 404)
  }

  const fields =
    'owned_product_catalogs{id,name,product_count},client_product_catalogs{id,name,product_count}'
  const url = `${GRAPH_API_BASE}/${encodeURIComponent(businessId)}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(accessToken)}`
  const response = await fetch(url)
  const data = (await response.json()) as {
    error?: { message?: string }
    owned_product_catalogs?: { data?: Array<{ id: string; name?: string; product_count?: number }> }
    client_product_catalogs?: { data?: Array<{ id: string; name?: string; product_count?: number }> }
  }

  if (data?.error) {
    throw serviceError(data.error.message || 'Failed to fetch product catalogues')
  }

  type CatalogNode = { id: string; name?: string; product_count?: number }
  const owned: CatalogNode[] = data?.owned_product_catalogs?.data || []
  const client: CatalogNode[] = data?.client_product_catalogs?.data || []
  const seen = new Set<string>()

  return [...owned, ...client]
    .filter((catalog) => {
      if (!catalog?.id || seen.has(catalog.id)) return false
      seen.add(catalog.id)
      return true
    })
    .map((catalog) => ({
      id: catalog.id,
      name: catalog.name || catalog.id,
      productCount: catalog.product_count ?? null,
    }))
}

export async function listMetaSyncLogs(siteId: string) {
  const logs = await getDb()
    .collection(META_SYNC_LOGS)
    .find({ siteId })
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray()

  return logs.map((log) => ({
    id: String(log._id),
    method: log.method || null,
    status: log.status || null,
    siteId: log.siteId || null,
    catalogId: log.catalogId || null,
    catalogueName: log.catalogueName || null,
    createdAt: log.createdAt || null,
    data: log.data || null,
  }))
}

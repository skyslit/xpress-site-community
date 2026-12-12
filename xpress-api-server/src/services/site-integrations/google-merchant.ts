import { getDb } from '../../db'
import { CONNECTED_GOOGLE_ACCOUNTS, GMC_SYNC_LOGS } from './schemas'

const TYPE = 'google-merchant'
const MERCHANT_API_ACCOUNTS_BASE = 'https://merchantapi.googleapis.com/accounts/v1'

function serviceError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status })
}

type SyncStatus = 'active' | 'inactive'

type GoogleAccountDoc = {
  _id: unknown
  siteId: string
  refreshAt?: Date | string
  data?: {
    name?: string
    email?: string
    token?: {
      access_token?: string
      refresh_token?: string | null
      expires_in?: number
      scope?: string
      token_type?: string
    }
  }
  googleUserId?: string
  selectedMerchantId?: string
  selectedMerchantName?: string
  selectedAggregatorId?: string
  syncStatus?: string
  syncUpdatedAt?: Date
  createdAt?: Date
}

function toIntegration(account: GoogleAccountDoc) {
  const syncStatus: SyncStatus = account.syncStatus === 'active' ? 'active' : 'inactive'
  return {
    siteId: account.siteId,
    provider: 'google_merchant_center',
    isConnected: syncStatus === 'active',
    isGoogleAccountConnected: true,
    googleUserId: account.googleUserId || null,
    name: account.data?.name || null,
    email: account.data?.email || null,
    selectedMerchantId: account.selectedMerchantId || null,
    selectedMerchantName: account.selectedMerchantName || null,
    selectedAggregatorId: account.selectedAggregatorId || null,
    syncStatus,
    syncUpdatedAt: account.syncUpdatedAt || null,
    createdAt: account.createdAt || null,
    refreshAt: account.refreshAt || null,
  }
}

async function refreshAccessToken(account: GoogleAccountDoc): Promise<string | null> {
  const refreshToken = account.data?.token?.refresh_token
  const clientId = process.env.GOOGLE_CLIENT_ID || ''
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || ''

  if (!refreshToken || !clientId || !clientSecret) {
    return null
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  })

  const tokenData = (await response.json()) as {
    access_token?: string
    expires_in?: number
    scope?: string
    token_type?: string
  }

  if (!response.ok || !tokenData?.access_token) {
    console.error('google-merchant token refresh failed', tokenData)
    return null
  }

  const expiresInSeconds = Number(tokenData.expires_in) || 3600
  const refreshAt = new Date(Date.now() + Math.max(expiresInSeconds - 300, 60) * 1000)

  await getDb().collection(CONNECTED_GOOGLE_ACCOUNTS).updateOne(
    { _id: account._id },
    {
      $set: {
        'data.token.access_token': tokenData.access_token,
        'data.token.expires_in': tokenData.expires_in,
        'data.token.scope': tokenData.scope || account.data?.token?.scope,
        'data.token.token_type': tokenData.token_type || account.data?.token?.token_type,
        refreshAt,
        updatedAt: new Date(),
      },
    },
  )

  return tokenData.access_token
}

export async function getGoogleMerchantAccessToken(siteId: string): Promise<string | null> {
  const account = (await getDb().collection(CONNECTED_GOOGLE_ACCOUNTS).findOne({
    siteId,
    type: TYPE,
    isActive: true,
  })) as GoogleAccountDoc | null

  if (!account?.data?.token?.access_token) {
    return null
  }

  const refreshAt = account.refreshAt ? new Date(account.refreshAt).getTime() : 0
  const needsRefresh = !refreshAt || refreshAt <= Date.now()

  if (needsRefresh) {
    const refreshed = await refreshAccessToken(account)
    if (refreshed) return refreshed
  }

  return account.data.token.access_token
}

export async function getGoogleMerchantIntegration(siteId: string) {
  const account = (await getDb().collection(CONNECTED_GOOGLE_ACCOUNTS).findOne({
    siteId,
    type: TYPE,
    isActive: true,
  })) as GoogleAccountDoc | null

  if (!account) return null

  return toIntegration(account)
}

export async function putGoogleMerchantSync(
  siteId: string,
  body: {
    syncStatus: SyncStatus
    selectedMerchantId?: string
    selectedMerchantName?: string
    selectedAggregatorId?: string
  },
) {
  const syncStatus = body.syncStatus
  const selectedMerchantId = (body.selectedMerchantId || '').trim()
  const selectedMerchantName = (body.selectedMerchantName || '').trim()
  const selectedAggregatorId = (body.selectedAggregatorId || '').trim()

  if (syncStatus === 'active' && !selectedMerchantId) {
    throw serviceError('selectedMerchantId is required to start sync')
  }

  const col = getDb().collection(CONNECTED_GOOGLE_ACCOUNTS)
  const account = await col.findOne({ siteId, type: TYPE, isActive: true })
  if (!account) {
    throw serviceError('Google Merchant Center is not connected', 404)
  }

  const now = new Date()
  const $set: Record<string, unknown> = {
    syncStatus,
    syncUpdatedAt: now,
    updatedAt: now,
  }

  if (syncStatus === 'active') {
    $set.selectedMerchantId = selectedMerchantId
    $set.selectedMerchantName = selectedMerchantName || selectedMerchantId
    $set.selectedAggregatorId = selectedAggregatorId || null
    $set.syncStartedAt = now
  }

  await col.updateOne({ _id: account._id }, { $set })
  const updated = (await col.findOne({ _id: account._id })) as GoogleAccountDoc
  return toIntegration(updated)
}

export async function disconnectGoogleMerchant(siteId: string) {
  await getDb().collection(CONNECTED_GOOGLE_ACCOUNTS).updateOne(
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

export type MerchantChoice = {
  id: string
  name: string
  resourceName?: string | null
  aggregatorId?: string | null
  websiteUrl?: string | null
  isTestAccount?: boolean
}

export async function listGoogleMerchants(siteId: string): Promise<MerchantChoice[]> {
  const accessToken = await getGoogleMerchantAccessToken(siteId)
  if (!accessToken) {
    throw serviceError('Google Merchant Center is not connected', 404)
  }

  const merchantsById = new Map<string, MerchantChoice>()
  let pageToken: string | undefined

  do {
    const url = new URL(`${MERCHANT_API_ACCOUNTS_BASE}/accounts`)
    url.searchParams.set('pageSize', '250')
    if (pageToken) url.searchParams.set('pageToken', pageToken)

    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const data = (await response.json()) as {
      error?: { message?: string; status?: string }
      accounts?: Array<{
        name?: string
        accountId?: string | number
        accountName?: string
        testAccount?: boolean
      }>
      nextPageToken?: string
    }

    if (!response.ok) {
      throw serviceError(
        data?.error?.message || data?.error?.status || 'Failed to list Merchant Center accounts',
        500,
      )
    }

    for (const account of data.accounts || []) {
      const id = account.accountId != null ? String(account.accountId) : ''
      if (!id || merchantsById.has(id)) continue
      merchantsById.set(id, {
        id,
        name: account.accountName || id,
        resourceName: account.name || `accounts/${id}`,
        aggregatorId: null,
        websiteUrl: null,
        isTestAccount: account.testAccount === true,
      })
    }

    pageToken = data.nextPageToken || undefined
  } while (pageToken)

  return Array.from(merchantsById.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
}

function formatPrice(price: unknown): string | null {
  if (!price) return null
  if (typeof price === 'string') return price
  if (typeof price !== 'object' || price === null) return null
  const record = price as { amountMicros?: unknown; currencyCode?: string }
  const micros = Number(record.amountMicros)
  const currency = record.currencyCode || 'INR'
  if (!Number.isFinite(micros)) return null
  return `${(micros / 1_000_000).toFixed(2)} ${currency}`
}

export async function listGoogleMerchantSyncLogs(siteId: string) {
  const logs = await getDb()
    .collection(GMC_SYNC_LOGS)
    .find({ siteId })
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray()

  return logs.map((log) => {
    const attrs = (log.data?.productAttributes || {}) as Record<string, unknown>
    return {
      id: String(log._id),
      method: log.method || null,
      status: log.status || null,
      error: log.error || null,
      siteId: log.siteId || null,
      merchantId: log.merchantId || null,
      merchantName: log.merchantName || null,
      dataSourceName: log.dataSourceName || null,
      createdAt: log.createdAt || null,
      data: {
        id: log.data?.offerId || null,
        title: attrs.title || null,
        price: formatPrice(attrs.salePrice) || formatPrice(attrs.price),
        availability: attrs.availability || null,
        brand: attrs.brand || null,
      },
    }
  })
}

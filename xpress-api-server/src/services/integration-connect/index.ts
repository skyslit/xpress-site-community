import { createHmac } from 'crypto'
import { getDb } from '../../db'
import { toInternalPluginUrl } from '../../lib/plugin-internal-url'

const CATALOG_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/
const PAYMENT_METHODS = 'payment_methods'
const SHIPMENT_PROVIDERS = 'shipment_providers'

export class IntegrationConnectError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export type IntegrationConnectAction = 'connect' | 'status' | 'disconnect' | 'cleanup' | 'shipments/book' | 'shipments/record' | 'shipments/saved-box'

export type IntegrationConnectTarget = {
  baseUrl: string
  hashSecret: string
}

export function signIntegrationConnect(
  action: IntegrationConnectAction,
  siteId: string,
  ts: number,
  hashSecret: string,
): string {
  return createHmac('sha256', hashSecret).update(`${action}.${siteId}.${ts}`).digest('hex')
}

export function buildConnectRedirect(
  baseUrl: string,
  siteId: string,
  ts: number,
  verify: string,
): string {
  return buildPluginUrl(baseUrl, 'connect', siteId, ts, verify)
}

export function buildPluginUrl(
  baseUrl: string,
  pathname: string,
  siteId: string,
  ts: number,
  verify: string,
): string {
  const url = new URL(pathname, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
  url.searchParams.set('siteId', siteId)
  url.searchParams.set('ts', String(ts))
  url.searchParams.set('verify', verify)
  return url.toString()
}

export async function fetchIntegrationConnection(
  target: IntegrationConnectTarget,
  siteId: string,
  action: 'status' | 'disconnect',
): Promise<{ connected: boolean }> {
  const ts = Math.floor(Date.now() / 1000)
  const verify = signIntegrationConnect(action, siteId, ts, target.hashSecret)
  const response = await fetch(toInternalPluginUrl(buildPluginUrl(target.baseUrl, action, siteId, ts, verify)), {
    method: action === 'status' ? 'GET' : 'POST',
  })
  if (!response.ok) {
    throw new IntegrationConnectError('Failed to reach the integration', 502)
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new IntegrationConnectError('The integration returned an invalid response', 502)
  }

  const connected = Boolean(
    body && typeof body === 'object' && (body as { connected?: unknown }).connected === true,
  )
  return { connected }
}

async function getCatalogTarget(collection: string, integrationId: string): Promise<IntegrationConnectTarget> {
  const id = integrationId.trim()
  if (!CATALOG_ID.test(id)) {
    throw new IntegrationConnectError('A valid integration id is required')
  }

  const doc = await getDb().collection(collection).findOne(
    { id },
    { projection: { baseUrl: 1, hashSecret: 1 } },
  )

  if (!doc) {
    throw new IntegrationConnectError('Integration not found')
  }

  const baseUrl = typeof doc.baseUrl === 'string' ? doc.baseUrl.trim() : ''
  const hashSecret = typeof doc.hashSecret === 'string' ? doc.hashSecret.trim() : ''
  if (!baseUrl || !hashSecret) {
    throw new IntegrationConnectError('This integration is missing a connect URL or secret')
  }

  let parsed: URL
  try {
    parsed = new URL(baseUrl)
  } catch {
    throw new IntegrationConnectError('This integration has an invalid connect URL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new IntegrationConnectError('This integration has an invalid connect URL')
  }

  return { baseUrl, hashSecret }
}

export async function getIntegrationConnectTarget(
  integrationType: string,
  integrationId: string,
): Promise<IntegrationConnectTarget> {
  if (integrationType === 'payment') {
    return getCatalogTarget(PAYMENT_METHODS, integrationId)
  }
  if (integrationType === 'shipment') {
    return getCatalogTarget(SHIPMENT_PROVIDERS, integrationId)
  }
  throw new IntegrationConnectError('Unknown integration type')
}

export async function cleanupShipmentPlugins(siteId: string): Promise<void> {
  const docs = await getDb()
    .collection(SHIPMENT_PROVIDERS)
    .find({}, { projection: { baseUrl: 1, hashSecret: 1 } })
    .toArray()

  await Promise.all(docs.map(async (doc) => {
    const baseUrl = typeof doc.baseUrl === 'string' ? doc.baseUrl.trim() : ''
    const hashSecret = typeof doc.hashSecret === 'string' ? doc.hashSecret.trim() : ''
    if (!baseUrl || !hashSecret) return
    const ts = Math.floor(Date.now() / 1000)
    const verify = signIntegrationConnect('cleanup', siteId, ts, hashSecret)
    try {
      const response = await fetch(toInternalPluginUrl(buildPluginUrl(baseUrl, 'cleanup', siteId, ts, verify)), { method: 'POST' })
      if (!response.ok) console.error('Shipment plugin cleanup failed', response.status)
    } catch (error) {
      console.error('Shipment plugin cleanup failed', error)
    }
  }))
}

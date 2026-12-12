import { getDb } from '../../db'
import { resolveWhatsAppCreds } from '../../lib/whatsapp-cloud'
import {
  SITE_INTEGRATIONS_COLLECTION,
  type IdIntegrationProvider,
} from './schemas'

function serviceError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status })
}

export async function getIdIntegration(siteId: string, provider: IdIntegrationProvider) {
  const doc = await getDb()
    .collection(SITE_INTEGRATIONS_COLLECTION)
    .findOne({ siteId, provider })

  if (!doc) return null

  const base = {
    siteId: doc.siteId as string,
    provider: doc.provider as string,
    isConnected: Boolean(doc.isConnected),
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  }

  switch (provider) {
    case 'google_analytics':
      return {
        ...base,
        measurementId: (doc.measurementId as string) || '',
        hasApiSecret: Boolean(doc.apiSecret),
      }
    case 'microsoft_clarity':
      return {
        ...base,
        projectId: (doc.projectId as string) || '',
      }
    case 'google_tag_manager':
      return {
        ...base,
        containerId: (doc.containerId as string) || '',
        environmentId: (doc.environmentId as string) || '',
      }
    case 'meta_pixel':
      return {
        ...base,
        pixelId: (doc.pixelId as string) || '',
        hasAccessToken: Boolean(doc.accessToken),
      }
    case 'google_search_console':
      return {
        ...base,
        hasVerificationToken: Boolean(doc.verificationToken),
      }
    case 'tawk_to':
      return {
        ...base,
        propertyId: (doc.propertyId as string) || '',
        widgetId: (doc.widgetId as string) || '',
      }
    case 'whatsapp_cloud':
      return {
        siteId: doc.siteId as string,
        provider: doc.provider as string,
        enabled: doc.enabled === true,
        createdAt: doc.createdAt ?? null,
        updatedAt: doc.updatedAt ?? null,
      }
  }
}

export async function putGoogleAnalytics(
  siteId: string,
  body: { measurementId: string; apiSecret?: string },
) {
  const now = new Date()
  const apiSecret = body.apiSecret?.trim() || undefined
  const col = getDb().collection(SITE_INTEGRATIONS_COLLECTION)
  const existing = await col.findOne({ siteId, provider: 'google_analytics' })

  await col.updateOne(
    { siteId, provider: 'google_analytics' },
    {
      $set: {
        siteId,
        provider: 'google_analytics',
        isConnected: true,
        measurementId: body.measurementId,
        updatedAt: now,
        ...(apiSecret !== undefined && { apiSecret }),
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )

  return {
    siteId,
    provider: 'google_analytics',
    isConnected: true,
    measurementId: body.measurementId,
    hasApiSecret:
      apiSecret !== undefined ? Boolean(apiSecret) : Boolean(existing?.apiSecret),
    updatedAt: now,
  }
}

export async function putMicrosoftClarity(siteId: string, projectId: string) {
  const now = new Date()
  await getDb().collection(SITE_INTEGRATIONS_COLLECTION).updateOne(
    { siteId, provider: 'microsoft_clarity' },
    {
      $set: {
        siteId,
        provider: 'microsoft_clarity',
        isConnected: true,
        projectId,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )
  return {
    siteId,
    provider: 'microsoft_clarity',
    isConnected: true,
    projectId,
    updatedAt: now,
  }
}

export async function putGoogleTagManager(
  siteId: string,
  body: { containerId: string; environmentId?: string },
) {
  const now = new Date()
  const environmentId = body.environmentId?.trim() || ''
  await getDb().collection(SITE_INTEGRATIONS_COLLECTION).updateOne(
    { siteId, provider: 'google_tag_manager' },
    {
      $set: {
        siteId,
        provider: 'google_tag_manager',
        isConnected: true,
        containerId: body.containerId,
        environmentId,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )
  return {
    siteId,
    provider: 'google_tag_manager',
    isConnected: true,
    containerId: body.containerId,
    environmentId,
    updatedAt: now,
  }
}

export async function putMetaPixel(
  siteId: string,
  body: { pixelId: string; accessToken?: string },
) {
  const now = new Date()
  const accessToken = body.accessToken?.trim() || undefined
  const col = getDb().collection(SITE_INTEGRATIONS_COLLECTION)
  const existing = await col.findOne({ siteId, provider: 'meta_pixel' })

  await col.updateOne(
    { siteId, provider: 'meta_pixel' },
    {
      $set: {
        siteId,
        provider: 'meta_pixel',
        isConnected: true,
        pixelId: body.pixelId,
        updatedAt: now,
        ...(accessToken !== undefined && { accessToken }),
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )

  return {
    siteId,
    provider: 'meta_pixel',
    isConnected: true,
    pixelId: body.pixelId,
    hasAccessToken:
      accessToken !== undefined ? Boolean(accessToken) : Boolean(existing?.accessToken),
    updatedAt: now,
  }
}

export async function putGoogleSearchConsole(
  siteId: string,
  verificationToken?: string,
) {
  const col = getDb().collection(SITE_INTEGRATIONS_COLLECTION)
  const existing = await col.findOne({ siteId, provider: 'google_search_console' })
  const token =
    verificationToken === undefined || verificationToken === null
      ? undefined
      : String(verificationToken).trim() || undefined

  if (!existing?.verificationToken && !token) {
    throw serviceError('verificationToken is required')
  }

  const now = new Date()
  const hasToken = token !== undefined ? Boolean(token) : Boolean(existing?.verificationToken)

  await col.updateOne(
    { siteId, provider: 'google_search_console' },
    {
      $set: {
        siteId,
        provider: 'google_search_console',
        isConnected: true,
        updatedAt: now,
        ...(token !== undefined && { verificationToken: token }),
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )

  return {
    siteId,
    provider: 'google_search_console',
    isConnected: true,
    hasVerificationToken: hasToken,
    updatedAt: now,
  }
}

export async function putTawkTo(
  siteId: string,
  body: { propertyId: string; widgetId: string },
) {
  const now = new Date()
  await getDb().collection(SITE_INTEGRATIONS_COLLECTION).updateOne(
    { siteId, provider: 'tawk_to' },
    {
      $set: {
        siteId,
        provider: 'tawk_to',
        isConnected: true,
        propertyId: body.propertyId,
        widgetId: body.widgetId,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )
  return {
    siteId,
    provider: 'tawk_to',
    isConnected: true,
    propertyId: body.propertyId,
    widgetId: body.widgetId,
    updatedAt: now,
  }
}

export async function putWhatsAppCloud(siteId: string, body: { enabled: boolean }) {
  const now = new Date()
  const enabled = Boolean(body.enabled)

  if (enabled && !resolveWhatsAppCreds()) {
    throw serviceError(
      'WhatsApp order updates are not available yet. Platform WhatsApp is not configured.',
      503,
    )
  }

  await getDb().collection(SITE_INTEGRATIONS_COLLECTION).updateOne(
    { siteId, provider: 'whatsapp_cloud' },
    {
      $set: {
        siteId,
        provider: 'whatsapp_cloud',
        enabled,
        updatedAt: now,
      },
      $unset: { isConnected: '' },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )

  return {
    siteId,
    provider: 'whatsapp_cloud',
    enabled,
    updatedAt: now,
  }
}

export async function deleteIdIntegration(siteId: string, provider: IdIntegrationProvider) {
  await getDb().collection(SITE_INTEGRATIONS_COLLECTION).deleteOne({ siteId, provider })
}

import { getDb } from '../db'
import { logInfo } from './story-log'

const SITE_INTEGRATIONS_COLLECTION = 'site-integrations'
const GRAPH_API_VERSION = 'v21.0'

export type WhatsAppCreds = {
  phoneNumberId: string
  accessToken: string
}

export type WhatsAppTemplateComponent = {
  type: 'body'
  parameters: Array<{ type: 'text'; text: string }>
}

/**
 * Digits-only E.164 for Meta `to` (no leading +).
 * Expects the number to already include country code; does not invent one.
 */
export function normalizeWhatsAppPhone(raw: string | null | undefined): string | null {
  if (!raw) return null
  let digits = String(raw).replace(/\D/g, '')
  if (!digits) return null
  // Strip international dial-out prefix (e.g. 00…)
  digits = digits.replace(/^00+/, '')
  if (digits.length < 8 || digits.length > 15) return null
  return digits
}

export async function isWhatsAppOrderNotifyEnabled(siteId: string): Promise<boolean> {
  const doc = await getDb()
    .collection(SITE_INTEGRATIONS_COLLECTION)
    .findOne({ siteId, provider: 'whatsapp_cloud' })
  return doc?.enabled === true
}

export function resolveWhatsAppCreds(): WhatsAppCreds | null {
  const phoneNumberId = String(process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID || '').trim()
  const accessToken = String(process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim()
  if (!phoneNumberId || !accessToken) return null
  return { phoneNumberId, accessToken }
}

export async function sendWhatsAppTemplate(options: {
  siteId: string
  to: string
  templateName: string
  languageCode?: string
  components?: WhatsAppTemplateComponent[]
}): Promise<string | null> {
  const {
    siteId,
    templateName,
    languageCode = process.env.WHATSAPP_TEMPLATE_LANG || 'en',
    components,
  } = options

  const to = normalizeWhatsAppPhone(options.to)
  if (!to) {
    logInfo('WhatsApp send skipped', { reason: 'invalid_to', templateName }, { siteId })
    return null
  }

  const creds = resolveWhatsAppCreds()
  if (!creds) {
    logInfo('WhatsApp send skipped', { reason: 'no_credentials', templateName }, { siteId })
    return null
  }

  const response = await fetch(
    `https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(creds.phoneNumberId)}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: languageCode },
          ...(components?.length ? { components } : {}),
        },
      }),
    },
  )

  const payload = (await response.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>
    error?: { message?: string }
  }

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ||
        `WhatsApp Graph API error (${response.status}) for template ${templateName}`,
    )
  }

  const messageId = payload?.messages?.[0]?.id || null
  logInfo('WhatsApp template sent', { templateName, to, messageId }, { siteId })
  return messageId
}

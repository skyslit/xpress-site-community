import { client } from '@/lib/http/client'
import { ApiError } from '@/lib/http/errors'
import {
  connectedAppsResponseSchema,
  consentDecisionResponseSchema,
  consentRequestResponseSchema,
  type ConnectedApp,
  type ConsentRequest,
} from './oauth.schemas'

/**
 * Connected apps (OAuth) are a hosted-product feature. On installs without it the server has no
 * /oauth2 routes and answers 404.
 */
export const fetchConsentRequest = async (requestId: string): Promise<ConsentRequest> => {
  const { data } = await client.get(`/oauth2/v1/requests/${encodeURIComponent(requestId)}`)
  return consentRequestResponseSchema.parse(data)
}

export const approveConsentRequest = async (requestId: string, siteIds: string[]): Promise<string> => {
  const { data } = await client.post(`/oauth2/v1/requests/${encodeURIComponent(requestId)}/approve`, { siteIds })
  return consentDecisionResponseSchema.parse(data).redirectTo
}

export const denyConsentRequest = async (requestId: string): Promise<string> => {
  const { data } = await client.post(`/oauth2/v1/requests/${encodeURIComponent(requestId)}/deny`)
  return consentDecisionResponseSchema.parse(data).redirectTo
}

/** Null when this install doesn't offer connected apps. */
export const fetchConnectedApps = async (siteId: string): Promise<ConnectedApp[] | null> => {
  try {
    const { data } = await client.get('/oauth2/v1/connections', { params: { siteId } })
    return connectedAppsResponseSchema.parse(data).connections
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export const disconnectApp = async (siteId: string, connectionId: string): Promise<void> => {
  await client.delete(`/oauth2/v1/connections/${encodeURIComponent(connectionId)}`, { params: { siteId } })
}

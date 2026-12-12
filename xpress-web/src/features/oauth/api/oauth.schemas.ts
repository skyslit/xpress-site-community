import { z } from 'zod'

/** Scopes a connected app can be given. Must match OAUTH_SCOPES on the API server. */
export const oauthScopeSchema = z.enum(['products', 'orders'])
export type OAuthScope = z.infer<typeof oauthScopeSchema>

export const consentSiteSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  domain: z.string().nullable(),
  permissions: z.array(z.string()),
})
export type ConsentSite = z.infer<typeof consentSiteSchema>

export const consentRequestResponseSchema = z.object({
  request: z.object({
    id: z.string(),
    scopes: z.array(oauthScopeSchema),
    expiresAt: z.string(),
    client: z.object({
      name: z.string(),
      uri: z.string().nullable(),
      logoUri: z.string().nullable(),
      redirectHost: z.string(),
    }),
  }),
  sites: z.array(consentSiteSchema),
})
export type ConsentRequest = z.infer<typeof consentRequestResponseSchema>

export const consentDecisionResponseSchema = z.object({ redirectTo: z.string() })

export const connectedAppSchema = z.object({
  id: z.string(),
  appName: z.string(),
  redirectHost: z.string(),
  scopes: z.array(z.string()),
  siteCount: z.number(),
  connectedBy: z.object({ userId: z.string(), email: z.string().nullable() }),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
})
export type ConnectedApp = z.infer<typeof connectedAppSchema>

export const connectedAppsResponseSchema = z.object({ connections: z.array(connectedAppSchema) })

import { z } from 'zod'

/** Longest lifetime a key may be issued for. */
export const API_KEY_MAX_LIFETIME_DAYS = 90
/** Active (non-expired, non-revoked) keys a site may hold at once. */
export const API_KEY_MAX_ACTIVE_PER_SITE = 10
export const API_KEY_DESCRIPTION_MAX_LENGTH = 200

export const createApiKeyBodySchema = z.object({
  description: z
    .string()
    .trim()
    .max(
      API_KEY_DESCRIPTION_MAX_LENGTH,
      `Description must be at most ${API_KEY_DESCRIPTION_MAX_LENGTH} characters`,
    )
    .optional()
    .default(''),
  expiresAt: z.iso.datetime({ offset: true, message: 'A valid expiry date is required' }),
})

export type CreateApiKeyBody = z.infer<typeof createApiKeyBodySchema>

export const apiKeyIdParamsSchema = z.object({
  id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid API key id'),
})

export type ApiKeyStatus = 'active' | 'expired'

/** What the dashboard sees: never the secret or its hash. */
export type ApiKeySummary = {
  id: string
  description: string
  /** First characters of the key, for recognising it in a list. */
  keyPreview: string
  status: ApiKeyStatus
  createdAt: string
  expiresAt: string
  lastUsedAt: string | null
  createdBy: { userId: string; email: string | null }
}

export class ApiKeyError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiKeyError'
    this.status = status
  }
}

import { z } from 'zod'

/** Must match API_KEY_MAX_LIFETIME_DAYS on the API server. */
export const API_KEY_MAX_LIFETIME_DAYS = 90
export const API_KEY_DESCRIPTION_MAX_LENGTH = 200

export const apiKeySchema = z.object({
  id: z.string(),
  description: z.string(),
  keyPreview: z.string(),
  status: z.enum(['active', 'expired']),
  createdAt: z.string(),
  expiresAt: z.string(),
  lastUsedAt: z.string().nullable(),
  createdBy: z.object({
    userId: z.string(),
    email: z.string().nullable(),
  }),
})

export type ApiKey = z.infer<typeof apiKeySchema>

export const apiKeyListResponseSchema = z.object({
  apiKeys: z.array(apiKeySchema),
})

export const createApiKeyResponseSchema = z.object({
  apiKey: apiKeySchema,
  secret: z.string(),
})

export type CreatedApiKey = z.infer<typeof createApiKeyResponseSchema>

export type CreateApiKeyPayload = {
  description: string
  expiresAt: string
}

export const API_KEY_EXPIRY_PRESETS = [7, 30, 60, 90] as const
export type ApiKeyExpiryChoice = `${(typeof API_KEY_EXPIRY_PRESETS)[number]}` | 'custom'

export const createApiKeyFormSchema = z
  .object({
    description: z
      .string()
      .trim()
      .max(
        API_KEY_DESCRIPTION_MAX_LENGTH,
        `Description must be at most ${API_KEY_DESCRIPTION_MAX_LENGTH} characters`,
      ),
    expiryChoice: z.enum(['7', '30', '60', '90', 'custom']),
    customExpiryDate: z.date().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.expiryChoice === 'custom' && !value.customExpiryDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['customExpiryDate'],
        message: 'Pick an expiry date',
      })
    }
  })

export type CreateApiKeyFormValues = z.infer<typeof createApiKeyFormSchema>

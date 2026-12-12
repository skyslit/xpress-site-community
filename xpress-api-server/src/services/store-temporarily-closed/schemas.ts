import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const TEMPORARILY_CLOSED_MESSAGE_MAX_LENGTH = 500
export const PRIVATE_PASSWORD_MIN_LENGTH = 6
export const PRIVATE_PASSWORD_MAX_LENGTH = 72

export const putTemporarilyClosedBodySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId is required'),
  temporarilyClosed: z.boolean(),
  temporarilyClosedMessage: z
    .string()
    .max(
      TEMPORARILY_CLOSED_MESSAGE_MAX_LENGTH,
      `Custom message must be ${TEMPORARILY_CLOSED_MESSAGE_MAX_LENGTH} characters or fewer`,
    )
    .optional(),
  privatePassword: z
    .string()
    .min(
      PRIVATE_PASSWORD_MIN_LENGTH,
      `Password must be at least ${PRIVATE_PASSWORD_MIN_LENGTH} characters`,
    )
    .max(
      PRIVATE_PASSWORD_MAX_LENGTH,
      `Password must be ${PRIVATE_PASSWORD_MAX_LENGTH} characters or fewer`,
    )
    .optional(),
})

export type PutTemporarilyClosedBody = z.infer<typeof putTemporarilyClosedBodySchema>

/** Canonical Mongo shape on `sites.temporarilyClosed`. */
export type TemporarilyClosedDoc = {
  enabled: boolean
  message: string
  passwordHash: string
  passwordUpdatedAt: Date | null
}

/** Public API status (never exposes passwordHash). */
export type TemporarilyClosedStatus = {
  temporarilyClosed: boolean
  temporarilyClosedMessage: string
  passwordSet: boolean
}

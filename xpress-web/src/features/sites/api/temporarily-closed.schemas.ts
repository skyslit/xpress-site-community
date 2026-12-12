import { z } from 'zod'

export const DEFAULT_TEMPORARILY_CLOSED_MESSAGE =
  'Our website is currently undergoing scheduled maintenance. We appreciate your patience and will be back soon!'

export const TEMPORARILY_CLOSED_MESSAGE_MAX_LENGTH = 500
export const PRIVATE_PASSWORD_MIN_LENGTH = 6
export const PRIVATE_PASSWORD_MAX_LENGTH = 72

export const temporarilyClosedStatusSchema = z.object({
  temporarilyClosed: z.boolean(),
  temporarilyClosedMessage: z.string(),
  passwordSet: z.boolean(),
})

export const updateTemporarilyClosedBodySchema = z.object({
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

export type TemporarilyClosedStatus = z.infer<typeof temporarilyClosedStatusSchema>
export type UpdateTemporarilyClosedBody = z.infer<
  typeof updateTemporarilyClosedBodySchema
>

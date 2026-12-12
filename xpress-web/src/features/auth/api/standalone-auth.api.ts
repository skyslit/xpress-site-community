import { z } from 'zod'
import { client } from '@/lib/http/client'
import { ApiError } from '@/lib/http/errors'
import { verifyOtpResponseSchema } from './auth.schemas'

/**
 * Password sign-in for self-hosted (STANDALONE_MODE) servers.
 * Mirrors xpress-api-server/src/routes/auth/standalone.ts. Every endpoint 404s
 * on a regular server, which is how the login page knows to use one-time codes.
 */

export const standaloneStatusSchema = z.object({
  enabled: z.literal(true),
  setupRequired: z.boolean(),
  securityQuestions: z.array(z.string()).min(2),
  passwordMinLength: z.number().int().positive(),
})

export type StandaloneStatus = z.infer<typeof standaloneStatusSchema>

/** Resolves null on servers without standalone sign-in. */
export const fetchStandaloneStatus = async (): Promise<StandaloneStatus | null> => {
  try {
    const { data } = await client.get('/auth/v1/standalone/status', {
      _skipAuthRefresh: true,
    })
    return standaloneStatusSchema.parse(data)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

const recoveryQuestionsSchema = z.object({
  questions: z.tuple([z.string(), z.string()]),
})

export const standaloneSetup = async (input: {
  email: string
  password: string
  securityQuestions: Array<{ question: string; answer: string }>
  deviceName: string
}) => {
  const { data } = await client.post('/auth/v1/standalone/setup', input, { _skipAuthRefresh: true })
  return verifyOtpResponseSchema.parse(data)
}

export const standaloneLogin = async (input: {
  email: string
  password: string
  deviceName: string
}) => {
  const { data } = await client.post('/auth/v1/standalone/login', input, { _skipAuthRefresh: true })
  return verifyOtpResponseSchema.parse(data)
}

export const fetchRecoveryQuestions = async (input: { email: string }) => {
  const { data } = await client.post('/auth/v1/standalone/recovery/questions', input, {
    _skipAuthRefresh: true,
  })
  return recoveryQuestionsSchema.parse(data).questions
}

export const resetPasswordWithAnswers = async (input: {
  email: string
  answers: [string, string]
  newPassword: string
  deviceName: string
}) => {
  const { data } = await client.post('/auth/v1/standalone/recovery/reset', input, {
    _skipAuthRefresh: true,
  })
  return verifyOtpResponseSchema.parse(data)
}

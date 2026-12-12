import { client } from '@/lib/http/client'
import { getAccessToken, getUserId } from '@/lib/auth/token-store'
import {
  generateChangeEmailOtpResponseSchema,
  generateOtpResponseSchema,
  deleteRequestBodySchema,
  deleteRequestResponseSchema,
  verifyChangeEmailOtpResponseSchema,
  verifyOtpResponseSchema,
  whoamiResponseSchema,
  type ChangeEmailPurpose,
  type DeleteRequestBody,
} from './auth.schemas'
import { toSessionFromWhoami, type Session } from './auth.types'

/**
 * One function per endpoint. Every response is parsed, so a backend contract
 * change surfaces here rather than as an undefined deep inside a component.
 */

export function webDeviceLabel(): string {
  const ua = navigator.userAgent

  let browser = 'Browser'
  if (/Edg\//.test(ua)) browser = 'Edge'
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera'
  else if (/CriOS\//.test(ua)) browser = 'Chrome'
  else if (/FxiOS\//.test(ua)) browser = 'Firefox'
  else if (/Chrome\//.test(ua)) browser = 'Chrome'
  else if (/Firefox\//.test(ua)) browser = 'Firefox'
  else if (/Safari\//.test(ua)) browser = 'Safari'

  let os = 'Unknown'
  if (/Windows/.test(ua)) os = 'Windows'
  else if (/CrOS/.test(ua)) os = 'ChromeOS'
  else if (/Android/.test(ua)) os = 'Android'
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS'
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS'
  else if (/Linux/.test(ua)) os = 'Linux'

  return `${browser} on ${os}`
}

export const generateOtp = async (input: { email: string; previousToken?: string }) => {
  const { data } = await client.post('/auth/v1/login/generate-otp-v2', {
    email: input.email,
    previousToken: input.previousToken,
  })

  return generateOtpResponseSchema.parse(data)
}

export const verifyOtp = async (input: { email: string; otp: string; token: string }) => {
  const { data } = await client.post('/auth/v1/login/verify-otp-v2', {
    email: input.email,
    otp: input.otp,
    token: input.token,
    role: 'USER',
    deviceType: 'web',
    deviceName: webDeviceLabel(),
  })

  return verifyOtpResponseSchema.parse(data)
}

export const fetchSession = async (): Promise<Session> => {
  const { data } = await client.get('/auth/v1/whoami')

  return toSessionFromWhoami(whoamiResponseSchema.parse(data))
}

export const logout = async () => {
  // Without a token there is no server session to revoke, so skip the round trip.
  if (!getAccessToken() || !getUserId()) return

  await client.post(
    '/auth/v1/logout',
    {},
    {
      /**
       * A 401 here means the session is already gone, which is the outcome we
       * wanted. Refreshing just to log out would be absurd.
       */
      _skipAuthRefresh: true,
    },
  )
}

export const generateChangeEmailOtp = async (input: {
  email: string
  purpose: ChangeEmailPurpose
  previousToken?: string
  currentEmailProof?: string
}) => {
  const { data } = await client.post('/auth/v1/change-email/generate-otp', input)
  return generateChangeEmailOtpResponseSchema.parse(data)
}

export const verifyChangeEmailOtp = async (input: {
  email: string
  otp: string
  token: string
  purpose: ChangeEmailPurpose
  currentEmailProof?: string
}) => {
  const { data } = await client.post('/auth/v1/change-email/verify-otp', input)
  return verifyChangeEmailOtpResponseSchema.parse(data)
}

export const submitDeleteRequest = async (input: DeleteRequestBody) => {
  const body = deleteRequestBodySchema.parse(input)
  const { data } = await client.post('/auth/v1/delete-request', body)
  return deleteRequestResponseSchema.parse(data)
}

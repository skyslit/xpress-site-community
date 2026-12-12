import axios from 'axios'
import { ZodError } from 'zod'

/**
 * xpress-api-server is inconsistent about its error envelope: route handlers
 * return `{ error }` while the auth middleware returns `{ message }`. Callers
 * should never have to know which one they hit, so both collapse to ApiError.
 */
export class ApiError extends Error {
  status: number
  /** Present only when the server actually said something; null on transport failures. */
  serverMessage: string | null

  constructor(message: string, status: number, serverMessage: string | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.serverMessage = serverMessage
  }

  get isUnauthorized() {
    return this.status === 401
  }

  get isForbidden() {
    return this.status === 403
  }

  /** No response at all: offline, DNS failure, CORS, or a timeout. */
  get isNetworkError() {
    return this.status === 0
  }
}

type ErrorEnvelope = { error?: unknown; message?: unknown }

const readServerMessage = (data: unknown): string | null => {
  if (typeof data === 'string' && data.trim()) return data
  if (!data || typeof data !== 'object') return null

  const envelope = data as ErrorEnvelope
  const raw = envelope.error ?? envelope.message

  return typeof raw === 'string' && raw.trim() ? raw : null
}

const NETWORK_ERROR = 'Something went wrong. Please check your connection and try again.'
const UNEXPECTED_ERROR = 'Something went wrong. Please try again.'

export const toApiError = (error: unknown): ApiError => {
  if (error instanceof ApiError) return error

  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return new ApiError(NETWORK_ERROR, 0)
    }

    const serverMessage = readServerMessage(error.response.data)

    return new ApiError(
      serverMessage ?? UNEXPECTED_ERROR,
      error.response.status,
      serverMessage,
    )
  }

  return new ApiError(
    error instanceof Error ? error.message : UNEXPECTED_ERROR,
    0,
  )
}

/** Shared toast / ErrorState copy for API failures across features. */
export const apiErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? fallback
  }
  if (!(error instanceof ApiError)) return fallback
  if (error.isNetworkError) return NETWORK_ERROR
  if (!error.serverMessage) return fallback
  return error.serverMessage
}

const TOKEN_LIKE = /\b(eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g

/**
 * Anything we log could end up in a browser console recording or a future error
 * reporter, so JWTs are stripped before a message leaves the app.
 */
export const scrubTokens = (value: string) => value.replace(TOKEN_LIKE, '[redacted-jwt]')

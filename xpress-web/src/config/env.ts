import { z } from 'zod'

/**
 * Validated at module load so a missing or malformed variable is a startup
 * failure with a readable message, rather than a stream of 404s at runtime.
 */
const envSchema = z.object({
  /**
   * Origin of xpress-api-server (e.g. https://services.xpress.site).
   * `/api` is appended in code — do not include it here.
   */
  VITE_API_BASE_URL: z
    .string()
    .min(1, 'VITE_API_BASE_URL is required')
    .transform((value) => value.replace(/\/+$/, '')),
  /** Primary domain — production: xpress.site, staging: xpress-test.in. */
  VITE_BASE_DOMAIN: z.string().min(1, 'VITE_BASE_DOMAIN is required'),
  VITE_LOCAL_RENDERER_URL: z.string().optional(),
  /**
   * Public media origin. Unset: https://cdn.{VITE_BASE_DOMAIN}.
   * Self-hosted with local storage: the renderer's /cdn, e.g. http://localhost:3000/cdn.
   */
  VITE_PUBLIC_ASSET_BASE_URL: z
    .string()
    .optional()
    .transform((value) => (value || '').trim().replace(/\/+$/, '')),
  /**
   * Self-hosted (single-site) installs: the storefront's own URL, e.g.
   * http://localhost:3000. When set, every store link uses it instead of
   * https://{site domain}. Unset on the hosted product.
   */
  VITE_STORE_URL: z
    .string()
    .optional()
    .transform((value) => (value || '').trim().replace(/\/+$/, '')),
  /**
   * Realtime (socket.io) server origin. Self-hosted installs set it to an
   * origin whose /socket.io/ is proxied to the socket server, e.g.
   * http://localhost:5090. Unset on the hosted product: https://socket.{base domain}.
   */
  VITE_SOCKET_URL: z
    .string()
    .optional()
    .transform((value) => (value || '').trim().replace(/\/+$/, '')),
  /**
   * Base URL of the PDF service (its /api/v1/pdf renders invoices and labels).
   * Self-hosted installs proxy it on their own port, e.g.
   * http://localhost:5090/_xpress/pdf. Unset on the hosted product: https://pdf.{base domain}.
   */
  VITE_PDF_URL: z
    .string()
    .optional()
    .transform((value) => (value || '').trim().replace(/\/+$/, '')),
  /** reCAPTCHA v3 site key for public form submit. */
  VITE_RECAPTCHA_SITE_KEY: z.string().optional().default(''),
})

/** Prefer container-injected /config.js so one image can serve test and prod. */
function readEnv(): unknown {
  if (typeof window !== 'undefined' && window.__XPRESS_WEB_ENV__) {
    return window.__XPRESS_WEB_ENV__
  }
  return import.meta.env
}

const parsed = envSchema.safeParse(readEnv())

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n')

  throw new Error(`Invalid environment configuration:\n${issues}`)
}

export const env = parsed.data

/** Axios / OAuth base — always `{VITE_API_BASE_URL}/api`. */
export const apiBaseUrl = `${env.VITE_API_BASE_URL}/api`

export type Env = typeof env

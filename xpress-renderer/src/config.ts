/**
 * Renderer config for environment-dependent URLs.
 * Keeps PDF/AI base URLs in one place, aligned with the Expo app and web app,
 * which both use https://pdf.<base domain>.
 */

/** Used only when BASE_DOMAIN is not set. */
const FALLBACK_PDF_BASE_URLS = {
  production: 'https://pdf.xpress.site',
  test: 'https://pdf.xpress-test.in',
} as const;

/**
 * Base URL for the PDF API (e.g. /api/v1/pdf).
 *
 * 1. PDF_PUBLIC_URL when set (self-hosted installs serve it themselves, e.g. /_xpress/pdf).
 * 2. https://pdf.<BASE_DOMAIN>, so each environment uses its own PDF service.
 *    NODE_ENV is not used for this: the test cluster runs with NODE_ENV=production.
 * 3. Otherwise the production or test URL by NODE_ENV.
 */
export function getPdfApiBaseUrl(): string {
  const configured = String(process.env.PDF_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;

  const baseDomain = String(process.env.BASE_DOMAIN || '').trim().toLowerCase();
  if (/^[a-z0-9.-]+$/.test(baseDomain)) {
    return `https://pdf.${baseDomain}`;
  }

  return process.env.NODE_ENV === 'production'
    ? FALLBACK_PDF_BASE_URLS.production
    : FALLBACK_PDF_BASE_URLS.test;
}

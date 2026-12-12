export const PRODUCT_EXPORT_JOBS = 'productExportJobs'

/** Pending/processing jobs with no heartbeat for this long are marked failed. */
export const EXPORT_JOB_STALE_MS = 5 * 60 * 1000

/** Hard cap for mode=all before the job starts. */
export const MAX_EXPORT_PRODUCTS = 1_000

/** Max product IDs accepted for mode=selected. */
export const MAX_EXPORT_SELECTED = 500

/** Products loaded per batch while building the CSV. */
export const EXPORT_BATCH_SIZE = 150

/**
 * Soft ceiling for the finished CSV stored on the job document.
 * Sized for the 1_000-product cap; leaves headroom under MongoDB's 16 MB BSON limit.
 */
export const MAX_EXPORT_CSV_BYTES = 5 * 1024 * 1024

/**
 * Secondary guard when variants/images inflate the sheet.
 * ~20 rows per product at MAX_EXPORT_PRODUCTS (options + sparse image rows).
 */
export const MAX_EXPORT_ROWS = 20_000

/** Keep completed CSV bytes on the job for this long; cleaned on next export or stale expire. */
export const EXPORT_CSV_RETENTION_MS = 24 * 60 * 60 * 1000

/**
 * After remount, auto-offer download for a completed job finished within this window
 * (if bytes are still present).
 */
export const EXPORT_RESUME_DOWNLOAD_MS = 15 * 60 * 1000

export const EXPORT_DOWNLOAD_FILENAME = 'xpress-products-export.csv'

export const EXPORT_TOO_LARGE_MESSAGE =
  'Export is too large for one file. Export a smaller selection, or shorten product descriptions and try again.'

export function exportCollectionName(source: 'published' | 'unpublished') {
  return source === 'unpublished' ? 'unpublishedProducts' : 'products'
}

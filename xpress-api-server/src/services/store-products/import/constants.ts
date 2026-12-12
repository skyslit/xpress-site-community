export const PRODUCT_IMPORT_JOBS = 'productImportJobs'

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024
export const MAX_IMPORT_ROWS = 200
export const MAX_IMPORT_PRODUCTS = 50
export const MAX_VARIANTS_PER_HANDLE = 100
/** Pending/processing jobs with no heartbeat for this long are marked failed. */
export const IMPORT_JOB_STALE_MS = 5 * 60 * 1000

/** 1 GiB in bytes. Change plan limits only in PLAN_MEDIA_QUOTA_BYTES below. */
const GB = 1024 ** 3

/**
 * Per-plan media storage caps (library images, videos, review photos).
 * Soft quota: assert on upload size; workers may raise billed bytes after processing.
 * Edit a value here to change the limit — nowhere else.
 */
export const PLAN_MEDIA_QUOTA_BYTES = {
  trial: 1 * GB,
  lite: 1 * GB,
  litePlus: 2 * GB,
  pro: 5 * GB,
  /** Same ceiling as pro — product max is 5 GiB. */
  commercial: 5 * GB,
} as const

export type MediaQuotaPlanId = keyof typeof PLAN_MEDIA_QUOTA_BYTES

/** Plans allowed to upload site videos (images remain available on all plans). */
export const VIDEO_UPLOAD_PLAN_IDS = [
  'litePlus',
  'pro',
  'commercial',
] as const satisfies ReadonlyArray<MediaQuotaPlanId>

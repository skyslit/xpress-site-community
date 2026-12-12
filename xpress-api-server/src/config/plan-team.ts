import type { MediaQuotaPlanId } from './plan-media-quota'

/** Plans allowed to invite team members. */
export const TEAM_INVITE_PLAN_IDS = [
  'litePlus',
  'pro',
  'commercial',
] as const satisfies ReadonlyArray<MediaQuotaPlanId>

/**
 * Seats per plan (active members, including the owner, plus live pending invites).
 * Change a cap only here — the team API reads this map.
 */
export const PLAN_TEAM_USER_LIMITS = {
  litePlus: 5,
  pro: 10,
  commercial: 10,
} as const satisfies Partial<Record<MediaQuotaPlanId, number>>

export function teamUserLimitForPlan(
  plan: string | null | undefined,
): number | undefined {
  if (
    plan != null &&
    Object.prototype.hasOwnProperty.call(PLAN_TEAM_USER_LIMITS, plan)
  ) {
    return PLAN_TEAM_USER_LIMITS[plan as keyof typeof PLAN_TEAM_USER_LIMITS]
  }
  return undefined
}

/** True when another plan in the map allows more seats. */
export function canUpgradeTeamUserLimit(limit: number): boolean {
  return Object.values(PLAN_TEAM_USER_LIMITS).some((value) => value > limit)
}

/** 403 text. Mentions upgrade only when another plan in the map allows more seats. */
export function teamUserLimitMessage(limit: number): string {
  if (canUpgradeTeamUserLimit(limit)) {
    return `This plan allows ${limit} users. Upgrade or remove a user to add more.`
  }
  return `This plan allows ${limit} users. Remove a user to add more.`
}

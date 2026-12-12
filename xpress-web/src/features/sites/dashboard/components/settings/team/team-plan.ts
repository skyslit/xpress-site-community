import { getPlanPrice } from '@/features/sites/lib/billing-plan-price'

/** Keep in sync with API `TEAM_INVITE_PLAN_IDS`. */
export const canInviteTeamMembers = (plan: string | null | undefined): boolean =>
  plan === 'litePlus' || plan === 'pro' || plan === 'commercial'

export function getInviteTeamPlanMessage(countryCode?: string | null): string {
  const { label } = getPlanPrice('litePlus', countryCode)
  return `Adding users requires the ${label} plan or higher.`
}

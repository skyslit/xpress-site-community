import {
  getBillingCurrency,
  getPlanPrice,
  type BillingPlanId,
} from '@/features/sites/lib/billing-plan-price'

export type Plan = {
  id: string
  title: string
  subtitle: string
  priceLabel: string
  priceLabelYearly: string
  cutOffPriceLabelYearly: string | null
  yearlyOffLabel: string | null
  features: string[]
  missingFeatures: string[]
  prioritySupport?: boolean
  recommended?: boolean
}

type PlanMeta = {
  id: BillingPlanId
  title: string
  subtitle: string
  features: string[]
  missingFeatures: string[]
  prioritySupport?: boolean
  recommended?: boolean
  /** INR-only strikethrough / off labels */
  inrCutOff: {
    labelYearly: string
    yearlyOffLabel: string
  }
}

const PLAN_META: PlanMeta[] = [
  {
    id: 'lite',
    title: 'Lite',
    subtitle: 'Suitable for starting your business online without risk',
    features: [
      'Online Store',
      '**Unlimited** visitors',
      '**Unlimited** orders',
      'Sell **Unlimited** products',
      '**1 GB** storage',
      'Only **1** user',
      'Chat and call support',
    ],
    missingFeatures: ['No custom domain', 'No video upload', 'No priority support'],
    inrCutOff: {
      labelYearly: '₹1,188',
      yearlyOffLabel: '₹99 off',
    },
  },
  {
    id: 'litePlus',
    title: 'Lite Plus',
    subtitle:
      'Perfect for improved trust and credibility with custom domain',
    features: [
      'Online Store',
      '**Unlimited** visitors',
      '**Unlimited** orders',
      'Sell **Unlimited** products',
      '**2 GB** storage',
      'Add up to **5** team members',
      'Connect your custom domain',
      "Remove 'Made with Xpress Site' text shown at the **bottom of your website**.",
      'Upload videos',
      'Chat and call support',
    ],
    missingFeatures: ['No priority support'],
    recommended: true,
    inrCutOff: {
      labelYearly: '₹3,480',
      yearlyOffLabel: '₹290 off',
    },
  },
  {
    id: 'pro',
    title: 'Pro',
    subtitle: 'Ideal for scaling your business with priority support',
    features: [
      'Online Store',
      '**Unlimited** visitors',
      '**Unlimited** orders',
      'Sell **Unlimited** products',
      '**5 GB** storage',
      'Add up to **10** team members',
      'Connect your custom domain',
      "Remove 'Made with Xpress Site' text shown at the **bottom of your website**.",
      'Upload videos',
      'Priority Chat and call support',
    ],
    missingFeatures: [],
    prioritySupport: true,
    inrCutOff: {
      labelYearly: '₹11,760',
      yearlyOffLabel: '₹3,920 off',
    },
  },
]

/** Max yearly discount vs monthly×12, from Pro (₹11,760 → ₹7,840). */
export const YEARLY_MAX_OFF_PERCENT = 33

const PLAN_IDS = PLAN_META.map((p) => p.id)

export const isBillingPlanId = (planId: string): boolean =>
  PLAN_IDS.includes(planId as BillingPlanId)

export const getPlansForCountry = (
  countryCode?: string | null,
): Plan[] => {
  const showInrCutOff = getBillingCurrency(countryCode) === 'INR'

  return PLAN_META.map((meta) => {
    const monthly = getPlanPrice(meta.id, countryCode, 'monthly')
    const yearly = getPlanPrice(meta.id, countryCode, 'yearly')
    return {
      id: meta.id,
      title: meta.title,
      subtitle: meta.subtitle,
      priceLabel: monthly.label,
      priceLabelYearly: yearly.label,
      cutOffPriceLabelYearly: showInrCutOff
        ? meta.inrCutOff.labelYearly
        : null,
      yearlyOffLabel: showInrCutOff ? meta.inrCutOff.yearlyOffLabel : null,
      features: meta.features,
      missingFeatures: meta.missingFeatures,
      prioritySupport: meta.prioritySupport,
      recommended: meta.recommended,
    }
  })
}

export const getDisplayFeatures = (
  plan: Plan,
  forWebsite: boolean,
): string[] => {
  if (!forWebsite) return plan.features
  return plan.features
    .map((f) =>
      f === 'Online Store / Business Website' ? 'Business site' : f,
    )
    .filter((f) => !/product|products/i.test(f))
}

export const getDisplayMissingFeatures = (
  plan: Plan,
  forWebsite: boolean,
): string[] => {
  if (!forWebsite) return plan.missingFeatures
  return plan.missingFeatures.filter((f) => !/product|products/i.test(f))
}

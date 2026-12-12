import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { getDb } from '../../db'
import { getPaymentsBaseUrl } from '../../lib/get-payments-base-url'
import { sendTemplatedEmail } from '../../lib/send-templated-email'

type ServiceError = Error & { status: number }

function serviceError(message: string, status = 400): ServiceError {
  const err = new Error(message) as ServiceError
  err.status = status
  return err
}

const SITE_DELETE_REASONS = [
  { key: 'too_expensive', label: 'Too expensive', requiresCustomText: false },
  { key: 'not_using', label: 'Not using anymore', requiresCustomText: false },
  { key: 'switching_platform', label: 'Switching platform', requiresCustomText: false },
  { key: 'business_closed', label: 'Business closed', requiresCustomText: false },
  { key: 'missing_features', label: 'Missing features I need', requiresCustomText: false },
  { key: 'other', label: 'Other', requiresCustomText: true },
] as const

type SiteDeleteReasonKey = (typeof SITE_DELETE_REASONS)[number]['key']

const reasonKeys = SITE_DELETE_REASONS.map((reason) => reason.key) as [
  SiteDeleteReasonKey,
  ...SiteDeleteReasonKey[],
]

export const softDeleteSiteBodySchema = z
  .object({
    reason: z.enum(reasonKeys),
    customReason: z.string().trim().max(500).optional(),
    source: z.enum(['self', 'system']).optional(),
  })
  .superRefine((data, ctx) => {
    const reason = SITE_DELETE_REASONS.find((item) => item.key === data.reason)
    if (!reason?.requiresCustomText) return
    if ((data.customReason ?? '').trim().length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['customReason'],
        message: 'Please provide a reason (at least 3 characters)',
      })
    }
  })

type SoftDeleteSiteBody = z.infer<typeof softDeleteSiteBodySchema>

/** Soft-deletes a site and logs to site_soft_deletes. No cascade wipe. */
export async function softDeleteSite(input: SoftDeleteSiteBody & {
  siteId: string
  deletedByUserId?: string | null
}): Promise<void> {
  const {
    siteId,
    reason: reasonKey,
    deletedByUserId = null,
    customReason: rawCustomReason,
    source = 'self',
  } = input

  if (!ObjectId.isValid(siteId) || siteId.length !== 24) {
    throw serviceError('A valid siteId is required')
  }

  const reason = SITE_DELETE_REASONS.find((item) => item.key === reasonKey)!
  const customReason = reason.requiresCustomText
    ? (rawCustomReason ?? '').trim()
    : undefined

  const siteObjectId = ObjectId.createFromHexString(siteId)
  const deletedAt = new Date()

  const updateResult = await getDb()
    .collection('sites')
    .updateOne(
      { _id: siteObjectId, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt, isSubscriptionActive: false } },
    )

  if (updateResult.matchedCount === 0) {
    throw serviceError('Site not found or already deleted', 404)
  }

  await getDb().collection('customers').updateOne(
    { siteId },
    {
      $set: {
        'subscription.isDeleted': true,
        'subscription.deletionRequestedAt': deletedAt,
      },
    },
  )

  await getDb().collection('site_soft_deletes').insertOne({
    siteId,
    reason: reason.key,
    reasonLabel: reason.label,
    ...(customReason ? { customReason } : {}),
    source,
    deletedByUserId,
    deletedAt,
  })

  const customer = await getDb().collection('customers').findOne({ siteId })
  if (
    customer?.subscription?.status === 'active' &&
    !customer.userCancelled &&
    String(customer.subscriptionId ?? '').startsWith('sub_')
  ) {
    const razorpayCancelResponse = await fetch(
      `${getPaymentsBaseUrl()}/subscription/cancel/${siteId}`,
      { method: 'POST' },
    )

    if (!razorpayCancelResponse.ok) {
      console.error(
        'Failed to cancel Razorpay subscription during soft-delete',
        await razorpayCancelResponse.text(),
      )
      throw serviceError('Failed to cancel Razorpay subscription', 500)
    }
  }

  // Notify the site owner (sites.createdBy → users.email)
  try {
    const site = await getDb()
      .collection('sites')
      .findOne(
        { _id: siteObjectId },
        { projection: { companyName: 1, title: 1, createdBy: 1 } },
      )
    const ownerId = site?.createdBy ? String(site.createdBy) : ''
    if (!ownerId || !ObjectId.isValid(ownerId)) return

    const user = await getDb()
      .collection('users')
      .findOne(
        { _id: ObjectId.createFromHexString(ownerId) },
        { projection: { email: 1 } },
      )
    const toEmail = user?.email?.trim()
    if (!toEmail) return

    const companyName = site?.companyName || site?.title || 'Your Store'
    const userName = toEmail.split('@')[0] || 'there'
    const deletionReason =
      source === 'system'
        ? 'has been without a subscription for more than a month on Xpress Site.'
        : 'has been deleted as per your request.'

    await sendTemplatedEmail(
      'site-soft-deleted',
      {
        userName: userName.charAt(0).toUpperCase() + userName.slice(1).toLowerCase(),
        companyName,
        deletionReason,
        siteId,
      },
      toEmail,
      `Your site ${companyName} has been deleted`,
      undefined,
      undefined,
      false,
      siteId,
    )
  } catch (error) {
    console.error('Failed to send soft-delete notice email', error)
  }
}

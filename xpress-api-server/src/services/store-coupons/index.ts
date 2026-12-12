import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getPaymentMethods } from '../store-payment-methods'
import {
  normalizeCouponPayload,
  parseCouponBody,
  serviceError,
  type NormalizedCouponFields,
} from './schemas'

const COLLECTION = 'store-coupons'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function assertPaymentMethodLimits(siteId: string, fields: NormalizedCouponFields) {
  if (!fields.limitPaymentMethods) return

  const activeIds = new Set(
    (await getPaymentMethods(siteId))
      .filter((m) => m.isEnabled && m.isConnected)
      .map((m) => m.id),
  )

  if (activeIds.size < 2) {
    throw serviceError(
      'At least two active payment methods are required to limit payment methods',
      400,
    )
  }

  for (const id of fields.allowedPaymentMethodIds) {
    if (!activeIds.has(id)) {
      throw serviceError(`Payment method "${id}" is not an active payment method`, 400)
    }
  }
}

export async function listCoupons(siteId: string) {
  const docs = await getDb()
    .collection(COLLECTION)
    .find({ siteId })
    .sort({ createdAt: -1 })
    .toArray()

  return docs
}

export async function getCoupon(siteId: string, couponId: string) {
  const doc = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId, _id: new ObjectId(couponId) })

  if (!doc) throw serviceError('Coupon not found', 404)
  return doc
}

export async function createCoupon(siteId: string, body: unknown) {
  const fields = normalizeCouponPayload(parseCouponBody(body))
  await assertPaymentMethodLimits(siteId, fields)
  const coll = getDb().collection(COLLECTION)

  if (await coll.findOne({ siteId, code: fields.code })) {
    throw serviceError('This code already exists', 409)
  }

  const now = new Date()
  const doc = {
    siteId,
    ...fields,
    usesCount: 0,
    active: true,
    createdAt: now,
    updatedAt: now,
  }

  const { insertedId } = await coll.insertOne(doc)
  return { ...doc, _id: insertedId }
}

export async function updateCoupon(siteId: string, couponId: string, body: unknown) {
  const fields: NormalizedCouponFields = normalizeCouponPayload(parseCouponBody(body))
  await assertPaymentMethodLimits(siteId, fields)
  const coll = getDb().collection(COLLECTION)
  const oid = new ObjectId(couponId)

  const existing = await coll.findOne({ _id: oid, siteId })
  if (!existing) throw serviceError('Coupon not found', 404)

  if (fields.code !== existing.code) {
    const clash = await coll.findOne({ siteId, code: fields.code, _id: { $ne: oid } })
    if (clash) throw serviceError('This code already exists', 409)
  }

  await coll.updateOne(
    { _id: oid, siteId },
    {
      $set: {
        ...fields,
        updatedAt: new Date(),
      },
    },
  )

  const updated = await coll.findOne({ _id: oid, siteId })
  if (!updated) throw serviceError('Coupon not found', 404)
  return updated
}

export async function deleteCoupon(siteId: string, couponId: string) {
  const result = await getDb()
    .collection(COLLECTION)
    .deleteOne({ siteId, _id: new ObjectId(couponId) })

  if (result.deletedCount === 0) throw serviceError('Coupon not found', 404)
}

export async function getCouponStats(siteId: string, couponId: string) {
  const coupon = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId, _id: new ObjectId(couponId) })

  if (!coupon) throw serviceError('Coupon not found', 404)

  const codeNorm = String(coupon.code ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')

  if (!codeNorm) {
    return { orderCount: 0, totalSales: 0, totalDiscount: 0 }
  }

  const codePattern = new RegExp(`^${escapeRegex(codeNorm)}$`, 'i')
  const rows = await getDb()
    .collection('orders')
    .find(
      {
        siteId,
        status: { $nin: ['pending', 'cancelled', 'refunded', 'failed'] },
        paymentStatus: { $nin: ['refunded', 'failed'] },
        'pricing.couponCode': codePattern,
      },
      { projection: { pricing: 1, coupons: 1, version: 1 } },
    )
    .toArray()

  let totalSales = 0
  let totalDiscount = 0

  for (const doc of rows) {
    const p = doc.pricing as Record<string, unknown> | undefined
    if (!p) continue

    const sale = Number(p.totalWithTax ?? p.total ?? 0)
    if (Number.isFinite(sale)) totalSales += sale

    if (doc.version === '2') {
      const coupons = Array.isArray(doc.coupons) ? doc.coupons : []
      const couponObj = coupons.find(
        (c: { code?: string }) =>
          String(c?.code ?? '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '') === codeNorm,
      ) as { totalDiscountApplied?: number } | undefined
      if (couponObj) {
        totalDiscount += Number(couponObj.totalDiscountApplied ?? 0) || 0
      }
    } else {
      const disc = Number(p.discount ?? 0)
      if (Number.isFinite(disc) && disc >= 1) totalDiscount += disc
    }
  }

  return {
    orderCount: rows.length,
    totalSales: round2(totalSales),
    totalDiscount: round2(totalDiscount),
  }
}

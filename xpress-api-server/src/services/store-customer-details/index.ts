import { getDb } from '../../db'

const COLLECTION = 'customerDetails'

export async function listCustomerDetails(siteId: string, limit: number) {
  const items = await getDb()
    .collection(COLLECTION)
    .find({ siteId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()

  return { customerDetails: items }
}

export async function saveCustomerDetail(input: {
  siteId: string
  customerInfo: { name?: string; email?: string; phone?: string; secondaryPhone?: string }
  deliveryAddress?: {
    name?: string
    address?: string
    city?: string
    state?: string
    pinCode?: string
    country?: string
    phone?: string
  }
}) {
  const name = String(input.customerInfo?.name ?? '').trim()
  const email = String(input.customerInfo?.email ?? '').trim()
  const phone = String(input.customerInfo?.phone ?? '').trim()
  const secondaryPhone = String(input.customerInfo?.secondaryPhone ?? '').trim()

  if (!name) {
    throw Object.assign(new Error('Customer name is required'), { status: 400 })
  }
  if (!email && !phone) {
    throw Object.assign(new Error('Either email or phone is required'), { status: 400 })
  }

  const normalizedDeliveryAddress = {
    name: String(input.deliveryAddress?.name ?? name).trim(),
    address: String(input.deliveryAddress?.address ?? '').trim(),
    city: String(input.deliveryAddress?.city ?? '').trim(),
    state: String(input.deliveryAddress?.state ?? '').trim(),
    pinCode: String(input.deliveryAddress?.pinCode ?? '').trim(),
    country: String(input.deliveryAddress?.country ?? '').trim(),
    phone: String(input.deliveryAddress?.phone ?? phone).trim(),
  }

  const now = new Date()
  const insertResult = await getDb().collection(COLLECTION).insertOne({
    siteId: input.siteId,
    customerInfo: { name, email, phone, ...(secondaryPhone ? { secondaryPhone } : {}) },
    deliveryAddress: normalizedDeliveryAddress,
    orderId: null,
    createdAt: now,
    updatedAt: now,
  })

  const created = await getDb().collection(COLLECTION).findOne({ _id: insertResult.insertedId })
  if (!created) {
    throw Object.assign(new Error('Failed to save customer details'), { status: 500 })
  }

  return { customerDetail: created }
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { serviceError } from '../store-coupons/schemas'
import {
  ABANDONED_CART_IDLE_MS,
  type ListAbandonedCartsQuery,
} from './schemas'

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildAbandonedCartsFilter(
  siteId: string,
  idleBefore: Date,
  convertedCartObjectIds: ObjectId[],
  search?: string,
): Record<string, unknown> {
  // Require a non-whitespace character so list matches detail trim() checks.
  const andClauses: Record<string, unknown>[] = [
    {
      $or: [
        { 'customerAddress.email': { $regex: /\S/ } },
        { 'customerAddress.phone': { $regex: /\S/ } },
      ],
    },
  ]

  if (search?.trim()) {
    const searchRegex = { $regex: escapeRegex(search.trim()), $options: 'i' }
    andClauses.push({
      $or: [
        { 'customerAddress.name': searchRegex },
        { 'customerAddress.email': searchRegex },
        { 'customerAddress.phone': searchRegex },
      ],
    })
  }

  const filter: Record<string, unknown> = {
    siteId,
    'items.0': { $exists: true },
    updatedAt: { $lt: idleBefore },
    type: { $ne: 'in-app-sale' },
    $and: andClauses,
  }

  if (convertedCartObjectIds.length > 0) {
    filter._id = { $nin: convertedCartObjectIds }
  }

  return filter
}

async function getConvertedCartObjectIds(siteId: string): Promise<ObjectId[]> {
  const cartIds = await getDb()
    .collection('orders')
    .distinct('cartId', {
      siteId,
      status: { $ne: 'pending' },
      cartId: { $type: 'string', $ne: '' },
    })

  return cartIds
    .filter((id): id is string => typeof id === 'string' && ObjectId.isValid(id))
    .map((id) => new ObjectId(id))
}

export async function listAbandonedCarts(query: ListAbandonedCartsQuery) {
  const { siteId, page, limit, search } = query
  const idleBefore = new Date(Date.now() - ABANDONED_CART_IDLE_MS)
  const skip = (page - 1) * limit
  const cartsCollection = getDb().collection('carts')

  const convertedCartObjectIds = await getConvertedCartObjectIds(siteId)
  const filter = buildAbandonedCartsFilter(
    siteId,
    idleBefore,
    convertedCartObjectIds,
    search,
  )

  const [carts, totalCount] = await Promise.all([
    cartsCollection
      .find(filter, {
        projection: {
          updatedAt: 1,
          customerAddress: 1,
          items: 1,
          totalWithTax: 1,
        },
      })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    cartsCollection.countDocuments(filter),
  ])

  const totalPages = Math.ceil(totalCount / limit) || 1

  return {
    carts: carts.map((cart) => ({
      _id: cart._id,
      updatedAt: cart.updatedAt,
      customerInfo: {
        name: cart.customerAddress?.name,
        email: cart.customerAddress?.email,
        phone: cart.customerAddress?.phone,
      },
      itemCount: cart.items.reduce(
        (sum: number, item: { quantity?: number }) => sum + (Number(item.quantity) || 0),
        0,
      ),
      totalWithTax: cart.totalWithTax || 0,
    })),
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasMore: page < totalPages,
    },
  }
}

export async function getAbandonedCart(siteId: string, cartId: string) {
  if (!ObjectId.isValid(cartId)) {
    throw serviceError('Invalid Cart ID format', 400)
  }

  const idleBefore = new Date(Date.now() - ABANDONED_CART_IDLE_MS)
  const cart = await getDb().collection('carts').findOne({
    _id: new ObjectId(cartId),
    siteId,
  })

  if (!cart) {
    throw serviceError('Abandoned cart not found', 404)
  }

  if (cart.type === 'in-app-sale') {
    throw serviceError('Abandoned cart not found', 404)
  }

  if (!Array.isArray(cart.items) || cart.items.length === 0) {
    throw serviceError('Abandoned cart not found', 404)
  }

  const email = cart.customerAddress?.email?.trim() || ''
  const phone = cart.customerAddress?.phone?.trim() || ''
  if (!email && !phone) {
    throw serviceError('Abandoned cart not found', 404)
  }

  if (!(cart.updatedAt instanceof Date) || cart.updatedAt >= idleBefore) {
    throw serviceError('Abandoned cart not found', 404)
  }

  const converted = await getDb().collection('orders').findOne(
    {
      siteId,
      cartId: String(cart._id),
      status: { $ne: 'pending' },
    },
    { projection: { _id: 1 } },
  )
  if (converted) {
    throw serviceError('Abandoned cart not found', 404)
  }

  return { cart }
}

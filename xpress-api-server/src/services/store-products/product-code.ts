import { ObjectId } from 'mongodb'
import { getDb } from '../../db'

const PRODUCTS = 'products'

/** Case-insensitive match for a non-empty product code on this store. */
export async function findOtherProductWithCode(
  siteId: string,
  productCode: string,
  exceptProductId?: string,
) {
  const code = productCode.trim()
  if (!code) return null

  const filter: Record<string, unknown> = {
    siteId,
    productCode: { $type: 'string', $ne: '' },
    $expr: {
      $eq: [{ $toLower: { $ifNull: ['$productCode', ''] } }, code.toLowerCase()],
    },
  }
  if (exceptProductId && ObjectId.isValid(exceptProductId)) {
    filter._id = { $ne: new ObjectId(exceptProductId) }
  }

  return getDb().collection(PRODUCTS).findOne(filter, { projection: { _id: 1 } })
}

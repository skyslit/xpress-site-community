import { getDb } from '../../db'
import {
  DEFAULT_PRODUCT_SETTINGS,
  type ProductSettings,
} from './schemas'

const COLLECTION = 'store-settings'

function serviceError(message: string, status: number): Error & { status: number } {
  const err = new Error(message) as Error & { status: number }
  err.status = status
  return err
}

export async function getProductSettings(siteId: string): Promise<ProductSettings> {
  const storeSettings = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId }, { projection: { productSettings: 1, _id: 0 } })

  const raw = storeSettings?.productSettings as ProductSettings | undefined

  return {
    showStockOnStore: raw?.showStockOnStore ?? DEFAULT_PRODUCT_SETTINGS.showStockOnStore,
  }
}

export async function putProductSettings(
  siteId: string,
  productSettings: ProductSettings,
): Promise<{ productSettings: ProductSettings; modifiedCount: number }> {
  const result = await getDb().collection(COLLECTION).updateOne(
    { siteId },
    {
      $set: {
        productSettings,
        updatedAt: new Date(),
      },
    },
  )

  if (result.matchedCount === 0) {
    throw serviceError('Store settings not found', 404)
  }

  return {
    productSettings,
    modifiedCount: result.modifiedCount,
  }
}

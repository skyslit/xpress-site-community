import moment from 'moment'
import { ObjectId, type Db } from 'mongodb'
import { enqueueSyncProductBrands } from './sync-product-brands'
import { removeSiteLinks } from '../../lib/remove-site-links'

export async function runProductDeleteSideEffects(
  db: Db,
  siteId: string,
  productId: string,
  options: { softDelete: boolean },
) {
  const now = moment().utc().toDate()

  await db.collection('productVarients').updateMany(
    { siteId, 'mappings.productId': productId },
    {
      $set: {
        'mappings.$[m].productId': null,
        'mappings.$[m].slug': '',
        'mappings.$[m].productTitle': '',
        'mappings.$[m].productImageId': '',
        updatedAt: now,
      },
    },
    { arrayFilters: [{ 'm.productId': productId }] },
  )

  const categoryRelations = await db
    .collection('categoryProducts')
    .find({ siteId, productId })
    .toArray()

  const collectionRelations = await db
    .collection('collectionProducts')
    .find({ siteId, productId })
    .toArray()

  await removeSiteLinks(db, siteId, { productId }, now)

  if (categoryRelations.length > 0) {
    await db.collection('categoryProducts').deleteMany({ siteId, productId })
    const categoryIds = categoryRelations.map((rel) => rel.categoryId)
    await db.collection('categories').updateMany(
      { _id: { $in: categoryIds.map((id) => new ObjectId(id)) } },
      { $inc: { productCount: -1 } },
    )
  }

  if (collectionRelations.length > 0) {
    await db.collection('collectionProducts').deleteMany({ siteId, productId })
    const collectionIds = collectionRelations.map((rel) => rel.collectionId)
    await db.collection('collections').updateMany(
      { _id: { $in: collectionIds.map((id) => new ObjectId(id)) } },
      { $inc: { productCount: -1 } },
    )
  }

  await db.collection('instagram-post-trackers').updateMany(
    { siteId, productIdsToLink: productId },
    {
      $pull: { productIdsToLink: productId } as any,
      $set: { updatedAt: new Date() },
    },
  )

  if (!options.softDelete) {
    await db.collection('productDigitalAssets').deleteMany({ siteId, productId })
  }

  await enqueueSyncProductBrands(siteId)

  return {
    removedFromCategories: categoryRelations.length,
    removedFromCollections: collectionRelations.length,
  }
}

import { ObjectId, type Db } from 'mongodb'

/**
 * Removes nav and footer links pointing at a deleted page, product or category, in both the live
 * site and the navbar staging copy. Many sites have no footerLinks at all, and an array update
 * on a missing path fails, so footer links are only touched where the array exists.
 */
export async function removeSiteLinks(db: Db, siteId: string, match: Record<string, string>, now: Date) {
  const _id = new ObjectId(siteId)
  const targets = [
    { collection: 'sites', prefix: 'site.' },
    { collection: 'navbar_staging', prefix: '' },
  ]
  for (const { collection, prefix } of targets) {
    const coll = db.collection(collection)
    await coll.updateOne(
      { _id },
      { $pull: { [`${prefix}navBarLinks`]: match } as any, $set: { updatedAt: now } },
    )
    await coll.updateOne(
      { _id, [`${prefix}footerLinks`]: { $type: 'array' } },
      { $pull: { [`${prefix}footerLinks.$[].links`]: match } as any },
    )
  }
}

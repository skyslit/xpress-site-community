import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { cleanupShipmentPlugins } from '../integration-connect'
import { deleteDomainRecords } from '../site-domains/delete-domain'
import { deleteSiteFile } from '../site-files'
import { deleteAllSiteVideos } from '../site-videos'

function serviceError(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status })
}

/**
 * Hard-deletes a site and related collections.
 * Mirrors xpress-web-app DELETE /api/site (`deleteSiteData`).
 */
export async function deleteSiteData(siteId: string): Promise<void> {
  if (!ObjectId.isValid(siteId) || String(siteId).length !== 24) {
    throw serviceError('A valid siteId is required')
  }

  const db = getDb()
  const siteObjectId = new ObjectId(siteId)
  const siteData = await db.collection('sites').findOne({ _id: siteObjectId })

  if (!siteData) {
    throw serviceError('Site not found')
  }

  if (siteData.markedForDeletion !== true) {
    throw serviceError('Site is not marked for deletion')
  }

  const companyName = siteData.companyName || siteData.title || null

  const purchasedDomains = await db.collection('purchased_domains').find({ siteId }).toArray()
  if (purchasedDomains.length > 0) {
    const reason =
      'You have domains purchased for this site. Please contact support to transfer domain and delete your site.'
    await db.collection('undeleted_sites').updateOne(
      { siteId },
      { $set: { siteId, reason, recordedAt: new Date() } },
      { upsert: true },
    )
    throw serviceError(reason)
  }

  const userTemplatesCount = await db.collection('user_templates').countDocuments({ siteId })
  if (userTemplatesCount > 0) {
    const reason =
      'You have user templates for this site. Please remove all templates first and try again.'
    await db.collection('undeleted_sites').updateOne(
      { siteId },
      { $set: { siteId, reason,  recordedAt: new Date() } },
      { upsert: true },
    )
    throw serviceError(reason)
  }

  // Remove files
  const allFiles = await db.collection('storage').find({ siteId }).toArray()
  await Promise.allSettled(
    allFiles.map(async (file) => {
      try {
        await deleteSiteFile({ siteId, fileId: String(file._id) })
      } catch (error) {
        console.error(error)
        await db.collection('failed_deletions').insertOne({
          siteId,
          type: 'file-deletion',
          fileId: String(file._id),
          error,
          payload: file,
        })
      }
    }),
  )
  await db.collection('storage').deleteMany({ siteId })

  // Remove videos + R2 prefixes `{siteId}/{videoId}/`
  try {
    await deleteAllSiteVideos(siteId)
  } catch (error) {
    console.error('Failed to delete site videos', siteId, error)
    await db.collection('failed_deletions').insertOne({
      siteId,
      type: 'videos-deletion',
      error,
    })
  }

  // Remove domains (Cloudflare + archive via shared helper)
  const allDomains = await db.collection('domains').find({ siteId }).toArray()
  for (const domain of allDomains) {
    try {
      await deleteDomainRecords(siteId, String(domain.domain))
    } catch (error) {
      console.error(error)
      await db.collection('failed_deletions').insertOne({
        siteId,
        type: 'domain-deletion',
        domainId: String(domain._id),
        payload: domain,
        error,
      })
    }
  }

  await cleanupShipmentPlugins(siteId)

  await Promise.all([
    db.collection('callback_requests').deleteMany({ siteId }),
    db.collection('chat_threads').deleteMany({ siteId }),
    db.collection('customers').deleteMany({ siteId }),
    db.collection('estimates').deleteMany({ siteId }),
    db.collection('jobs').deleteMany({ siteId }),
    db.collection('crawl_cache').deleteMany({ siteId }),
    db.collection('biz-profile-cache').deleteMany({ siteId }),
    db.collection('orders').deleteMany({ siteId }),
    db.collection('products').deleteMany({ siteId }),
    db.collection('categories').deleteMany({ siteId }),
    db.collection('collections').deleteMany({ siteId }),
    db.collection('collectionProducts').deleteMany({ siteId }),
    db.collection('categoryProducts').deleteMany({ siteId }),
    db.collection('carts').deleteMany({ siteId }),
    db.collection('store-settings').deleteMany({ siteId }),
    db.collection('site-credentials').deleteMany({ siteId }),
    db.collection('forms').deleteMany({ siteId }),
    db.collection('form-submissions').deleteMany({ siteId }),
    db.collection('analytics_added_to_cart').deleteMany({ siteId }),
    db.collection('analytics_attached_identities').deleteMany({ 'identity.siteId': siteId }),
    db.collection('analytics_attached_origins').deleteMany({ 'ip.siteId': siteId }),
    db.collection('analytics_product_orders').deleteMany({ siteId }),
    db.collection('analytics_product_views').deleteMany({ siteId }),
    db.collection('connected-accounts').deleteMany({ siteId }),
    db.collection('connected-google-accounts').deleteMany({ siteId }),
    db.collection('connected-meta-accounts').deleteMany({ siteId }),
    db.collection('customerDetails').deleteMany({ siteId }),
    db.collection('customers').deleteMany({ siteId }),
    db.collection('delivery-settings').deleteMany({ siteId }),
    db.collection('domains').deleteMany({ siteId }),
    db.collection('email_acks').deleteMany({ siteId }),
    db.collection('failed-webhook-unsubscribes').deleteMany({ siteId }),
    db.collection('form_submissions').deleteMany({ siteId }),
    db.collection('google-merchant-center-sync-logs').deleteMany({ siteId }),
    db.collection('instagram-post-trackers').deleteMany({ siteId }),
    db.collection('internal-analytics').deleteMany({ 'payload.siteId': siteId }),
    db.collection('meta-commerce-manager-sync-logs').deleteMany({ siteId }),
    db.collection('notification_last_user_checked').deleteMany({ siteId }),
    db.collection('notification_tickets').deleteMany({ siteId }),
    db.collection('notifications').deleteMany({ siteId }),
    db.collection('order_number_sequences').deleteMany({ siteId }),
    db.collection('pages').deleteMany({ siteId }),
    db.collection('pages_staging').deleteMany({ siteId }),
    db.collection('navbar_staging').deleteMany({ _id: siteObjectId }),
    db.collection('productVarients').deleteMany({ siteId }),
    db.collection('product_avg_reviews').deleteMany({ siteId }),
    db.collection('product_brands').deleteMany({ siteId }),
    db.collection('product_metrics').deleteMany({ siteId }),
    db.collection('product_reviews').deleteMany({ siteId }),
    db.collection('site_media_usage').deleteMany({ siteId }),
    db.collection('saved_boxes').deleteMany({ siteId }),
    db.collection('site-custom-scripts').deleteMany({ siteId }),
    db.collection('site-integrations').deleteMany({ siteId }),
    db.collection('site_user_roles').deleteMany({ siteId }),
    db.collection('site_invitations').deleteMany({ siteId }),
    db.collection('store-coupons').deleteMany({ siteId }),
    db.collection('store-offers').deleteMany({ siteId }),
    db.collection('subscription_email_acks').deleteMany({ siteId }),
    db.collection('subscription_strange_error').deleteMany({ userId: siteData?.createdBy }),
    db.collection('unpublishedProducts').deleteMany({ siteId }),
    db.collection('user_events').deleteMany({ 'payload.siteId': siteId }),
    db.collection('user_sessions').deleteMany({ websiteId: siteId }),
    db.collection('preview_endpoints').deleteMany({ siteId }),
  ])

  await db.collection('sites').deleteOne({ _id: siteObjectId })
  await db.collection('undeleted_sites').deleteOne({ siteId })

  const softDelete = await db.collection('site_soft_deletes').findOne(
    { siteId },
    { sort: { deletedAt: -1 } },
  )

  await db.collection('deleted_sites').insertOne({
    siteId,
    companyName,
    reason: softDelete?.reasonLabel ?? null,
    ...(softDelete?.customReason ? { customReason: softDelete.customReason } : {}),
    source: softDelete?.source === 'self' ? 'human' : 'system',
    deletedBy: softDelete?.deletedByUserId ?? null,
    deletedAt: new Date(),
  })
}

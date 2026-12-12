import { xpressQueue } from '@skyslit/xpress-defense'
import { syncSiteMediaUsage } from '../lib/site-media-usage'

const SyncSiteMediaUsageQueue = new xpressQueue.Queue('sync-site-media-usage')

SyncSiteMediaUsageQueue.onItem = async (item) => {
  const { items } = JSON.parse(item.content.payload) as {
    items?: Array<{ siteId?: string }>
  }

  const siteIds = (items ?? [])
    .map((entry) => entry.siteId)
    .filter((siteId): siteId is string => typeof siteId === 'string' && siteId.length > 0)

  if (siteIds.length > 0) {
    await Promise.all(
      siteIds.map(async (siteId) => {
        try {
          await syncSiteMediaUsage([siteId])
        } catch (error) {
          console.error('Failed to sync media usage', siteId, error)
        }
      }),
    )
  }

  console.log(`Synced media usage for ${siteIds.length} site(s)`)
}

export default SyncSiteMediaUsageQueue

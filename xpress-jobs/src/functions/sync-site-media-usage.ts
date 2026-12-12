require('dotenv').config()

import { getDb } from '../utils/db'
import { runJob } from '../utils/cron-log'
import { xpressQueue } from '@skyslit/xpress-defense'

const BATCH_SIZE = 10
const LOOKBACK_MS = 60 * 60 * 1000

async function main() {
  console.log('Starting site media usage sync job')

  const db = getDb()
  const oneHourAgo = new Date(Date.now() - LOOKBACK_MS)

  const docs = await db
    .collection('site_media_usage')
    .find(
      {
        updatedAt: { $gte: oneHourAgo },
        $or: [
          { lastSyncedAt: { $exists: false } },
          { $expr: { $lt: ['$lastSyncedAt', '$updatedAt'] } },
        ],
      },
      { projection: { siteId: 1 } },
    )
    .toArray()

  const siteIds = docs
    .map((doc) => doc.siteId)
    .filter((siteId): siteId is string => typeof siteId === 'string' && siteId.length > 0)

  const batches = siteIds.reduce(
    (acc, siteId, index) => {
      const batchIndex = Math.floor(index / BATCH_SIZE)
      if (!acc[batchIndex]) {
        acc[batchIndex] = []
      }
      acc[batchIndex].push({ siteId })
      return acc
    },
    [] as Array<Array<{ siteId: string }>>,
  )

  console.log(`Sites needing media usage sync: ${siteIds.length}`)
  console.log(`Total batches: ${batches.length}`)

  let pushed = 0
  let failed = 0
  for (const batch of batches) {
    if (batch.length === 0) continue
    try {
      const job = await xpressQueue.createJob(
        null,
        'sync-site-media-usage',
        JSON.stringify({ items: batch }),
        1,
      )
      await xpressQueue.pushToQueue('sync-site-media-usage', job)
      pushed++
    } catch (error) {
      failed++
      console.error(error)
    }
  }

  const result = `sites ${siteIds.length}, batches pushed ${pushed}, failed ${failed}`
  console.log(result)

  console.log('Closing DB connection')
  await db.client.close()
  await xpressQueue.closeRabbitMQConnection()
  return { result, failed }
}

runJob('sync-site-media-usage', main)

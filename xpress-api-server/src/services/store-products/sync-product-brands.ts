import { xpressQueue } from '@skyslit/xpress-defense'

export async function enqueueSyncProductBrands(siteId: string) {
  try {
    const job = await xpressQueue.createJob(
      siteId,
      'sync-product-brands',
      JSON.stringify({ siteId }),
      3,
    )
    await xpressQueue.pushToQueue('sync-product-brands', job)
  } catch (queueError) {
    console.error('Failed to enqueue sync-product-brands job:', queueError)
  }
}

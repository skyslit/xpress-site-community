import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import type { ProductMediaItem } from './product-media'
import { videoIdsFromMedia } from './product-media'
import { serviceError } from './schemas'

/**
 * Ensure every video media slot references a ready video owned by this site.
 */
export async function assertProductVideosReady(
  siteId: string,
  media: ProductMediaItem[] | undefined,
): Promise<void> {
  const videoIds = videoIdsFromMedia(media)
  if (videoIds.length === 0) return

  for (const videoId of videoIds) {
    if (!ObjectId.isValid(videoId)) {
      throw serviceError('Invalid video id in product media', 400)
    }
  }

  const docs = await getDb()
    .collection('videos')
    .find(
      {
        siteId,
        _id: { $in: videoIds.map((id) => new ObjectId(id)) },
        status: 'ready',
      },
      { projection: { _id: 1 } },
    )
    .toArray()

  if (docs.length !== videoIds.length) {
    throw serviceError(
      'One or more videos are not ready or do not belong to this site',
      400,
    )
  }
}

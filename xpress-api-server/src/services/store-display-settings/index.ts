import { getDb } from '../../db'
import {
  DEFAULT_DISPLAY_SETTINGS,
  type DisplaySettings,
} from './schemas'

const COLLECTION = 'store-settings'

function serviceError(message: string, status: number): Error & { status: number } {
  const err = new Error(message) as Error & { status: number }
  err.status = status
  return err
}

export async function getDisplaySettings(siteId: string): Promise<DisplaySettings> {
  const storeSettings = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId }, { projection: { displaySettings: 1, _id: 0 } })

  const raw = storeSettings?.displaySettings as DisplaySettings | undefined

  return {
    showPaymentBadges: raw?.showPaymentBadges ?? DEFAULT_DISPLAY_SETTINGS.showPaymentBadges,
  }
}

export async function putDisplaySettings(
  siteId: string,
  displaySettings: DisplaySettings,
): Promise<{ displaySettings: DisplaySettings; modifiedCount: number }> {
  const result = await getDb().collection(COLLECTION).updateOne(
    { siteId },
    {
      $set: {
        displaySettings,
        updatedAt: new Date(),
      },
    },
  )

  if (result.matchedCount === 0) {
    throw serviceError('Store settings not found', 404)
  }

  return {
    displaySettings,
    modifiedCount: result.modifiedCount,
  }
}

import { client } from '@/lib/http/client'
import {
  displaySettingsResponseSchema,
  displaySettingsSchema,
  type DisplaySettings,
} from './display-settings.schemas'

export const fetchDisplaySettings = async (siteId: string): Promise<DisplaySettings> => {
  const { data } = await client.get('/sites/v1/store/display-settings', {
    params: { siteId },
  })
  return displaySettingsResponseSchema.parse(data).displaySettings
}

export const updateDisplaySettings = async (
  siteId: string,
  displaySettings: DisplaySettings,
): Promise<DisplaySettings> => {
  const body = displaySettingsSchema.parse(displaySettings)
  const { data } = await client.put(
    '/sites/v1/store/display-settings',
    { displaySettings: body },
    { params: { siteId } },
  )
  return displaySettingsResponseSchema.parse(data).displaySettings
}

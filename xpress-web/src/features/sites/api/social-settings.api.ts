import { client } from '@/lib/http/client'
import {
  putSocialSettingsResponseSchema,
  socialSettingsDefaultsResponseSchema,
  socialSettingsResponseSchema,
  type SocialSettings,
} from './social-settings.schemas'

export const fetchSocialSettings = async (siteId: string) => {
  const { data } = await client.get('/sites/v1/store/social-settings', {
    params: { siteId },
  })
  return socialSettingsResponseSchema.parse(data).socialSettings
}

export const fetchSocialSettingsDefaults = async (siteId: string) => {
  const { data } = await client.get('/sites/v1/store/social-settings/defaults', {
    params: { siteId },
  })
  return socialSettingsDefaultsResponseSchema.parse(data)
}

export const updateSocialSettings = async (siteId: string, socialSettings: SocialSettings) => {
  const { data } = await client.put(
    '/sites/v1/store/social-settings',
    { socialSettings },
    { params: { siteId } },
  )
  return putSocialSettingsResponseSchema.parse(data)
}

import { client } from '@/lib/http/client'
import {
  socialLinksResponseSchema,
  type SocialLinks,
} from './social-links.schemas'

export const fetchSocialLinks = async (siteId: string): Promise<SocialLinks> => {
  const { data } = await client.get('/sites/v1/social-links', {
    params: { siteId },
  })
  return socialLinksResponseSchema.parse(data).socialLinks
}

export const updateSocialLinks = async (
  siteId: string,
  socialLinks: SocialLinks,
): Promise<SocialLinks> => {
  const { data } = await client.put(
    '/sites/v1/social-links',
    { socialLinks },
    { params: { siteId } },
  )
  return socialLinksResponseSchema.parse(data).socialLinks
}

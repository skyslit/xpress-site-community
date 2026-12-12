import { client } from '@/lib/http/client'
import { faviconSeoResponseSchema, type FaviconSeo } from './favicon-seo.schemas'

export const fetchFaviconSeo = async (siteId: string): Promise<FaviconSeo> => {
  const { data } = await client.get('/sites/v1/favicon-seo', {
    params: { siteId },
  })
  return faviconSeoResponseSchema.parse(data).faviconSeo
}

export const updateFaviconSeo = async (
  siteId: string,
  faviconSeo: FaviconSeo,
): Promise<FaviconSeo> => {
  const { data } = await client.put(
    '/sites/v1/favicon-seo',
    { faviconSeo },
    { params: { siteId } },
  )
  return faviconSeoResponseSchema.parse(data).faviconSeo
}

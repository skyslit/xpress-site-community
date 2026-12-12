import { client } from '@/lib/http/client'
import { basicInfoResponseSchema, type BasicInfo } from './basic-info.schemas'

export const fetchBasicInfo = async (siteId: string): Promise<BasicInfo> => {
  const { data } = await client.get('/sites/v1/basic-info', {
    params: { siteId },
  })
  return basicInfoResponseSchema.parse(data).basicInfo
}

export const updateBasicInfo = async (
  siteId: string,
  basicInfo: BasicInfo,
): Promise<BasicInfo> => {
  const { data } = await client.put(
    '/sites/v1/basic-info',
    { basicInfo },
    { params: { siteId } },
  )
  return basicInfoResponseSchema.parse(data).basicInfo
}

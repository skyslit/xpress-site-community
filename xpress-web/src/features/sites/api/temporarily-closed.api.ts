import { client } from '@/lib/http/client'
import {
  temporarilyClosedStatusSchema,
  type TemporarilyClosedStatus,
  type UpdateTemporarilyClosedBody,
} from './temporarily-closed.schemas'

export const fetchTemporarilyClosedStatus = async (
  siteId: string,
): Promise<TemporarilyClosedStatus> => {
  const { data } = await client.get('/sites/v1/store/temporarily-closed', {
    params: { siteId },
  })
  return temporarilyClosedStatusSchema.parse(data)
}

export const updateTemporarilyClosedStatus = async (
  siteId: string,
  body: UpdateTemporarilyClosedBody,
): Promise<TemporarilyClosedStatus> => {
  const { data } = await client.put('/sites/v1/store/temporarily-closed', {
    siteId,
    ...body,
  })
  return temporarilyClosedStatusSchema.parse(data)
}

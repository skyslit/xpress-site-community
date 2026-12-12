import { client } from '@/lib/http/client'
import {
  savedBoxSchema,
  savedBoxesListResponseSchema,
  type SavedBox,
} from './store-saved-boxes.schemas'
export const fetchSavedBoxes = async (siteId: string): Promise<SavedBox[]> => {
  const { data } = await client.get('/sites/v1/store/saved-boxes', {
    params: { siteId },
  })
  return savedBoxesListResponseSchema.parse(data).items
}
export const saveSavedBox = async (
  siteId: string,
  payload: { name: string; lengthCm: number; breadthCm: number; heightCm: number },
): Promise<SavedBox> => {
  const { data } = await client.post('/sites/v1/store/saved-boxes', payload, {
    params: { siteId },
  })
  return savedBoxSchema.parse(data)
}

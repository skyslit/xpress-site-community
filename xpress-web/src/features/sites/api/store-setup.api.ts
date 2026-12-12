import { client } from '@/lib/http/client'
import {
  storeSetupResponseSchema,
  type PatchStoreSetupBody,
  type StoreSetup,
} from './store-setup.schemas'

export const fetchStoreSetup = async (siteId: string): Promise<StoreSetup> => {
  const { data } = await client.get('/sites/v1/setup', {
    params: { siteId },
  })
  return storeSetupResponseSchema.parse(data).storeSetup
}

export const patchStoreSetup = async (
  siteId: string,
  patch: PatchStoreSetupBody,
): Promise<StoreSetup> => {
  const { data } = await client.patch('/sites/v1/setup', patch, {
    params: { siteId },
  })
  return storeSetupResponseSchema.parse(data).storeSetup
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import {
  DEFAULT_STORE_SETUP,
  type PatchStoreSetupBody,
  type StoreSetup,
} from './schemas'

const COLLECTION = 'sites'

function normalizeStoreSetup(raw: unknown): StoreSetup {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STORE_SETUP }
  const value = raw as Record<string, unknown>
  return {
    logo: value.logo === true,
    products: value.products === true,
    websiteCustomized: value.websiteCustomized === true,
    shared: value.shared === true,
  }
}

export async function getStoreSetup(siteId: string): Promise<StoreSetup> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne({ _id: new ObjectId(siteId) }, { projection: { storeSetup: 1 } })

  if (!site) {
    throw new Error('SITE_NOT_FOUND')
  }

  return normalizeStoreSetup(site.storeSetup)
}

export async function patchStoreSetup(
  siteId: string,
  patch: PatchStoreSetupBody,
): Promise<StoreSetup> {
  const $set: Record<string, true> = {}
  if (patch.logo) $set['storeSetup.logo'] = true
  if (patch.products) $set['storeSetup.products'] = true
  if (patch.websiteCustomized) $set['storeSetup.websiteCustomized'] = true
  if (patch.shared) $set['storeSetup.shared'] = true

  const result = await getDb()
    .collection(COLLECTION)
    .updateOne({ _id: new ObjectId(siteId) }, { $set })

  if (result.matchedCount === 0) {
    throw new Error('SITE_NOT_FOUND')
  }

  return getStoreSetup(siteId)
}

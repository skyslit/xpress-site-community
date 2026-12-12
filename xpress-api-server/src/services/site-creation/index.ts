import { createStoreSiteData } from './create-site-document';
import { bootstrapNewStore } from './bootstrap-new-store';
import type { BuiltStoreAddress, CreateStorePayload } from './types';

export async function createStoreSite(
    userId: string,
    payload: CreateStorePayload,
    storeAddress: BuiltStoreAddress,
) {
    const website = await createStoreSiteData(userId, payload, storeAddress);

    if (!website?._id) {
        return website;
    }

    await bootstrapNewStore(
        String(website._id),
        payload.businessCategory,
        storeAddress,
    );

    return website;
}

export {
  resolveCanCreateSite,
  syncSubscription,
} from './site-subscription';

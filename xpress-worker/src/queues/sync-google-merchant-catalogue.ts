import { xpressQueue } from "@skyslit/xpress-defense";
import { syncGoogleMerchantCenter } from "../functions/catalogue-sync/sync-google-merchant-center";

const SyncGoogleMerchantCatalogueQueue = new xpressQueue.Queue('sync-google-merchant-catalogue');

SyncGoogleMerchantCatalogueQueue.onItem = async (item) => {
    const { items } = JSON.parse(item.content.payload);

    if (items.length > 0) {
        await Promise.allSettled(items.map(async (item: any) => {
            await syncGoogleMerchantCenter(item.siteId);
        }));
    }

    console.log('Done!');
}

export default SyncGoogleMerchantCatalogueQueue;

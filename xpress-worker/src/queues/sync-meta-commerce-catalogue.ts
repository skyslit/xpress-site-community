import { xpressQueue } from "@skyslit/xpress-defense";
import { syncMetaCommerceManager } from "../functions/catalogue-sync/sync-meta-commerce-manager";

const SyncMetaCommerceCatalogueQueue = new xpressQueue.Queue('sync-meta-commerce-catalogue');

SyncMetaCommerceCatalogueQueue.onItem = async (item) => {
    const { items } = JSON.parse(item.content.payload);

    if (items.length > 0) {
        await Promise.allSettled(items.map(async (item: any) => {
            await syncMetaCommerceManager(item.siteId);
        }));
    }

    console.log('Done!');
}

export default SyncMetaCommerceCatalogueQueue;
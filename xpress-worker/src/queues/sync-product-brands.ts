import { xpressQueue } from "@skyslit/xpress-defense";
import { getDb } from "../core/db";

const SyncProductBrandsQueue = new xpressQueue.Queue('sync-product-brands');

SyncProductBrandsQueue.onItem = async (item) => {
    const db = getDb();

    const { siteId } = JSON.parse(item.content.payload);
    if (!siteId) {
        throw new Error('sync-product-brands: siteId is required');
    }

    await item.updateProgress(10, 'Fetching product brands');

    const products = await db.collection('products')
        .find({ siteId })
        .project({ brand: 1 })
        .toArray();

    const brands = [
        ...new Set(
            products
                .map((p: any) => (typeof p.brand === 'string' ? p.brand.trim() : ''))
                .filter(Boolean)
        ),
    ].sort((a, b) => a.localeCompare(b));

    await item.updateProgress(70, `Found ${brands.length} unique brands`);

    await db.collection('product_brands').updateOne(
        { siteId },
        {
            $set: {
                siteId,
                brands,
                updatedAt: new Date(),
            },
            $setOnInsert: {
                createdAt: new Date(),
            },
        },
        { upsert: true }
    );

    console.log(`Synced ${brands.length} brands for site ${siteId}`);
    await item.updateProgress(100, 'Completed');
};

export default SyncProductBrandsQueue;

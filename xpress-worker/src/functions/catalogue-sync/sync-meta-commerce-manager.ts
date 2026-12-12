import { ObjectId } from "mongodb";
import { getDb } from "../../core/db";
import { publicAssetUrl } from "../../lib/storage";

export function getFileUrl(fileId: string, siteId: string): string {
    if (!fileId || !siteId) {
        return '';
    }

    const isDefault = String(fileId).startsWith('defl-');
    if (isDefault === true) {
        siteId = 'default-images';
        fileId = fileId.replace('defl-', '');
    }

    return publicAssetUrl(`${siteId}/${fileId}`);
}

/** Meta Commerce Manager field limits — truncate instead of rejecting the item. */
const META_FIELD_LIMITS = {
    id: 100,
    title: 100,
    description: 5000,
    maxImages: 21,
} as const;

function truncateField(value: unknown, maxLength: number): string {
    const str = value == null ? '' : String(value);
    if (str.length <= maxLength) {
        return str;
    }
    return str.slice(0, maxLength);
}

async function syncProductsToMeta(catalogId: string, products: any[], accessToken: string, hostname: string, siteId: string, connectedAccountId: string, catalogueName: string) {
    let requests = products.map(p => {
        let image_link = null;
        let additional_image_link = null;
        const images = Array.isArray(p.images) ? p.images.slice(0, META_FIELD_LIMITS.maxImages) : [];
        if (images.length > 0) {
            image_link = getFileUrl(images[0], p.siteId);
            if (images.length > 1) {
                const imageUrls = images.slice(1).map(image => getFileUrl(image, p.siteId));
                additional_image_link = imageUrls.join(',');
            }
        }

        let price = `${p.price} INR`;
        let sale_price = null;
        if (typeof p?.originalPrice === 'number' && p?.originalPrice > 0) {
            price = `${p.originalPrice} INR`;
            sale_price = `${p.price} INR`;
        }

        return {
            method: "UPDATE", // upserts — creates if new, updates if existing
            data: {
                id: truncateField(p._id, META_FIELD_LIMITS.id),
                title: truncateField(p.name, META_FIELD_LIMITS.title),
                description: truncateField(p.description, META_FIELD_LIMITS.description),
                availability: p.inStock === true ? "in stock" : "out of stock",
                condition: "new",
                price,
                sale_price,
                link: `https://${hostname}/products/${p?.slug}`,
                image_link,
                brand: p.brand,
                additional_image_link
            },
        }
    });

    let date = new Date();
    // Split requests into batches of 500 and process each batch sequentially
    const batchSize = 500;
    let results: any[] = [];

    for (let i = 0; i < requests.length; i += batchSize) {
        const batch = requests.slice(i, i + batchSize);

        const res = await fetch(
            `https://graph.facebook.com/v25.0/${catalogId}/items_batch`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${accessToken}` },
                body: JSON.stringify({
                    item_type: "PRODUCT_ITEM",
                    requests: batch,
                }),
            }
        );
        results.push(res);
    }

    // Use the last response as the main result for compatibility with the rest of the function
    const res = results[results.length - 1];

    const db = getDb();

    const result = await res.json();

    if (res.ok) {
        await db.collection('meta-commerce-manager-sync-logs').insertMany(requests.map((r) => {
            return {
                ...r,
                siteId,
                catalogId,
                catalogueName,
                createdAt: date,
                status: 'success'
            }
        }));

        if (result?.handles?.length > 0) {
            await db.collection('connected-meta-accounts').updateOne({ _id: ObjectId.createFromHexString(connectedAccountId) }, { $set: { lastSyncedAt: new Date() } });
        }
    }

    return result;
}

export async function syncMetaCommerceManager(siteId: string) {
    console.log('Syncing Meta Commerce Manager for site: ', siteId);

    const db = getDb();
    const connectedMetaAccounts: any = await db.collection('connected-meta-accounts').findOne({ siteId: siteId, isActive: true, syncStatus: 'active' });
    if (!connectedMetaAccounts) {
        throw new Error('No connected Meta account found for site: ' + siteId);
    }

    console.log('Connected Meta account found for site: ', siteId);

    let lastSyncedAt = new Date(0);
    if (connectedMetaAccounts?.lastSyncedAt) {
        const isADateObject = connectedMetaAccounts.lastSyncedAt instanceof Date;
        if (isADateObject) {
            lastSyncedAt = connectedMetaAccounts.lastSyncedAt;
        }
    }

    const productsToSync = await db.collection('products').find({
        siteId,
        updatedAt: {
            $gt: lastSyncedAt
        }
    }).toArray();

    console.log('Products to sync: ', productsToSync.length);
    
    if (productsToSync?.length < 1) {
        console.log('No products to sync. Exiting...');
        return;
    }

    const accessToken = connectedMetaAccounts?.data?.longLivedToken?.access_token;

    if (!accessToken) {
        throw new Error('No access token found for connected Meta account: ' + siteId);
    }

    const selectedCatalogId = connectedMetaAccounts?.selectedCatalogId;

    if (!selectedCatalogId) {
        throw new Error('No selected catalog ID found for connected Meta account: ' + siteId);
    }

    const site = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) });
    if (!site) {
        throw new Error('No site found for site ID: ' + siteId);
    }

    const hostname = site?.site?.meta?.domains[0]?.domain;

    await syncProductsToMeta(selectedCatalogId, productsToSync, accessToken, hostname, siteId, String(connectedMetaAccounts?._id), connectedMetaAccounts?.selectedCatalogName);

    console.log('Done!');
}
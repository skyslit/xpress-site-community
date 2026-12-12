import { ObjectId } from "mongodb";
import { getDb } from "../../core/db";
import { getCanonicalDomain } from "../../utils/canonical-domain";
import moment from "moment";
import { publicAssetUrl } from "../../lib/storage";

const PRODUCTS_API_BASE = "https://merchantapi.googleapis.com/products/v1";
const DATASOURCES_API_BASE = "https://merchantapi.googleapis.com/datasources/v1";
const XPRESS_DATA_SOURCE_DISPLAY_NAME = "Xpress API";
const CONTENT_LANGUAGE = "en";
const FEED_LABEL = "IN";
const CURRENCY_CODE = "INR";
const INSERT_CONCURRENCY = 5;

const GOOGLE_FIELD_LIMITS = {
    title: 150,
    description: 5000,
    maxImages: 10,
} as const;

export function getFileUrl(fileId: string, siteId: string): string {
    if (!fileId || !siteId) {
        return "";
    }

    let resolvedSiteId = siteId;
    let resolvedFileId = fileId;
    const isDefault = String(fileId).startsWith("defl-");
    if (isDefault === true) {
        resolvedSiteId = "default-images";
        resolvedFileId = fileId.replace("defl-", "");
    }

    return publicAssetUrl(`${resolvedSiteId}/${resolvedFileId}`);
}

function truncateField(value: unknown, maxLength: number): string {
    const str = value == null ? "" : String(value);
    if (str.length <= maxLength) {
        return str;
    }
    return str.slice(0, maxLength);
}

function toAmountMicros(amount: number): string {
    return String(Math.round(Number(amount) * 1_000_000));
}

async function refreshGoogleAccessToken(account: any): Promise<string | null> {
    const refreshToken = account?.data?.token?.refresh_token;
    const clientId = process.env.GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";

    if (!refreshToken || !clientId || !clientSecret) {
        return null;
    }

    const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: "refresh_token",
        }),
    });

    const tokenData = await response.json();
    if (!response.ok || !tokenData?.access_token) {
        console.error("google-merchant token refresh failed", tokenData);
        return null;
    }

    const expiresInSeconds = Number(tokenData.expires_in) || 3600;
    const refreshAt = moment().add(Math.max(expiresInSeconds - 300, 60), "seconds").toDate();

    const db = getDb();
    const $set: Record<string, unknown> = {
        "data.token.access_token": tokenData.access_token,
        "data.token.expires_in": tokenData.expires_in,
        refreshAt,
        updatedAt: new Date(),
    };
    if (tokenData.scope) $set["data.token.scope"] = tokenData.scope;
    if (tokenData.token_type) $set["data.token.token_type"] = tokenData.token_type;
    if (tokenData.refresh_token) $set["data.token.refresh_token"] = tokenData.refresh_token;

    await db.collection("connected-google-accounts").updateOne({ _id: account._id }, { $set });

    return tokenData.access_token as string;
}

async function getAccessToken(account: any): Promise<string> {
    const refreshAt = account.refreshAt ? new Date(account.refreshAt).getTime() : 0;
    const needsRefresh = !refreshAt || refreshAt <= Date.now();

    if (needsRefresh) {
        const refreshed = await refreshGoogleAccessToken(account);
        if (refreshed) return refreshed;
    }

    const accessToken = account?.data?.token?.access_token;
    if (!accessToken) {
        throw new Error("No access token found for connected Google account");
    }
    return accessToken;
}

async function listDataSources(accountId: string, accessToken: string): Promise<any[]> {
    const sources: any[] = [];
    let pageToken: string | undefined;

    do {
        const url = new URL(`${DATASOURCES_API_BASE}/accounts/${encodeURIComponent(accountId)}/dataSources`);
        url.searchParams.set("pageSize", "100");
        if (pageToken) url.searchParams.set("pageToken", pageToken);

        const response = await fetch(url.toString(), {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data?.error?.message || "Failed to list Merchant Center data sources");
        }

        sources.push(...(data.dataSources || []));
        pageToken = data.nextPageToken || undefined;
    } while (pageToken);

    return sources;
}

async function createXpressDataSource(accountId: string, accessToken: string): Promise<string> {
    const response = await fetch(
        `${DATASOURCES_API_BASE}/accounts/${encodeURIComponent(accountId)}/dataSources`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                displayName: XPRESS_DATA_SOURCE_DISPLAY_NAME,
                primaryProductDataSource: {},
            }),
        }
    );

    const data = await response.json();
    if (!response.ok || !data?.name) {
        throw new Error(data?.error?.message || "Failed to create Merchant Center API data source");
    }

    return data.name as string;
}

function isDataSourceForMerchant(dataSourceName: unknown, merchantId: string): boolean {
    if (typeof dataSourceName !== "string" || !dataSourceName || !merchantId) {
        return false;
    }
    return dataSourceName.startsWith(`accounts/${merchantId}/`);
}

async function ensureDataSource(
    account: any,
    merchantId: string,
    accessToken: string
): Promise<string> {
    if (isDataSourceForMerchant(account.selectedDataSourceName, merchantId)) {
        return account.selectedDataSourceName as string;
    }

    const sources = await listDataSources(merchantId, accessToken);
    const existing =
        sources.find(
            (s) =>
                s?.input === "API" &&
                s?.primaryProductDataSource != null &&
                s?.displayName === XPRESS_DATA_SOURCE_DISPLAY_NAME
        ) ||
        sources.find((s) => s?.input === "API" && s?.primaryProductDataSource != null);

    const dataSourceName = existing?.name || (await createXpressDataSource(merchantId, accessToken));

    const db = getDb();
    await db.collection("connected-google-accounts").updateOne(
        { _id: account._id },
        {
            $set: {
                selectedDataSourceName: dataSourceName,
                updatedAt: new Date(),
            },
        }
    );

    return dataSourceName;
}

function buildProductInput(product: any, hostname: string) {
    const images = Array.isArray(product.images)
        ? product.images.slice(0, GOOGLE_FIELD_LIMITS.maxImages)
        : [];
    const imageLink = images.length > 0 ? getFileUrl(images[0], product.siteId) : null;
    const additionalImageLinks =
        images.length > 1
            ? images.slice(1).map((image: string) => getFileUrl(image, product.siteId))
            : [];

    let priceAmount = typeof product.price === "number" ? product.price : 0;
    let salePriceAmount: number | null = null;
    if (typeof product?.originalPrice === "number" && product.originalPrice > 0) {
        priceAmount = product.originalPrice;
        salePriceAmount = product.price;
    }

    const productAttributes: Record<string, unknown> = {
        title: truncateField(product.name, GOOGLE_FIELD_LIMITS.title),
        description: truncateField(product.description, GOOGLE_FIELD_LIMITS.description),
        link: `https://${hostname}/products/${product?.slug}`,
        availability: product.inStock === true ? "IN_STOCK" : "OUT_OF_STOCK",
        condition: "NEW",
        price: {
            amountMicros: toAmountMicros(priceAmount),
            currencyCode: CURRENCY_CODE,
        },
    };

    if (imageLink) {
        productAttributes.imageLink = imageLink;
    }
    if (additionalImageLinks.length > 0) {
        productAttributes.additionalImageLinks = additionalImageLinks;
    }
    if (product.brand) {
        productAttributes.brand = String(product.brand);
    }
    if (salePriceAmount != null) {
        productAttributes.salePrice = {
            amountMicros: toAmountMicros(salePriceAmount),
            currencyCode: CURRENCY_CODE,
        };
    }

    return {
        offerId: String(product._id),
        contentLanguage: CONTENT_LANGUAGE,
        feedLabel: FEED_LABEL,
        productAttributes,
    };
}

async function mapWithConcurrency<T, R>(
    items: T[],
    concurrency: number,
    mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let nextIndex = 0;

    async function worker() {
        while (nextIndex < items.length) {
            const current = nextIndex++;
            results[current] = await mapper(items[current], current);
        }
    }

    const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
    await Promise.all(workers);
    return results;
}

async function syncProductsToGoogle(params: {
    merchantId: string;
    dataSourceName: string;
    products: any[];
    accessToken: string;
    hostname: string;
    siteId: string;
    connectedAccountId: string;
    merchantName: string;
}) {
    const {
        merchantId,
        dataSourceName,
        products,
        accessToken,
        hostname,
        siteId,
        connectedAccountId,
        merchantName,
    } = params;

    const date = new Date();
    const requests = products.map((p) => buildProductInput(p, hostname));

    const outcomes = await mapWithConcurrency(requests, INSERT_CONCURRENCY, async (productInput) => {
        const url = `${PRODUCTS_API_BASE}/accounts/${encodeURIComponent(merchantId)}/productInputs:insert?dataSource=${encodeURIComponent(dataSourceName)}`;
        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(productInput),
            });
            const result = await response.json();
            return {
                productInput,
                ok: response.ok,
                result,
                error: response.ok ? null : result?.error?.message || "Insert failed",
            };
        } catch (error: any) {
            return {
                productInput,
                ok: false,
                result: null,
                error: error?.message || "Insert failed",
            };
        }
    });

    const db = getDb();
    const logs = outcomes.map((outcome) => ({
        method: "INSERT",
        data: outcome.productInput,
        siteId,
        merchantId,
        merchantName,
        dataSourceName,
        createdAt: date,
        status: outcome.ok ? "success" : "failed",
        error: outcome.error,
        response: outcome.result,
    }));

    if (logs.length > 0) {
        await db.collection("google-merchant-center-sync-logs").insertMany(logs);
    }

    const successCount = outcomes.filter((o) => o.ok).length;
    if (successCount > 0) {
        await db.collection("connected-google-accounts").updateOne(
            { _id: ObjectId.createFromHexString(connectedAccountId) },
            { $set: { lastSyncedAt: new Date() } }
        );
    }

    console.log(
        `Google Merchant sync for site ${siteId}: ${successCount}/${outcomes.length} products uploaded`
    );

    return { successCount, total: outcomes.length, outcomes };
}

export async function syncGoogleMerchantCenter(siteId: string) {
    console.log("Syncing Google Merchant Center for site: ", siteId);

    const db = getDb();
    const connectedGoogleAccount: any = await db.collection("connected-google-accounts").findOne({
        siteId,
        type: "google-merchant",
        isActive: true,
        syncStatus: "active",
    });

    if (!connectedGoogleAccount) {
        throw new Error("No connected Google Merchant account found for site: " + siteId);
    }

    console.log("Connected Google Merchant account found for site: ", siteId);

    let lastSyncedAt = new Date(0);
    if (connectedGoogleAccount?.lastSyncedAt) {
        const isADateObject = connectedGoogleAccount.lastSyncedAt instanceof Date;
        if (isADateObject) {
            lastSyncedAt = connectedGoogleAccount.lastSyncedAt;
        }
    }

    const productsToSync = await db
        .collection("products")
        .find({
            siteId,
            updatedAt: {
                $gt: lastSyncedAt,
            },
        })
        .toArray();

    console.log("Products to sync: ", productsToSync.length);

    if (productsToSync?.length < 1) {
        console.log("No products to sync. Exiting...");
        return;
    }

    const selectedMerchantId = connectedGoogleAccount?.selectedMerchantId;
    if (!selectedMerchantId) {
        throw new Error("No selected merchant ID found for connected Google account: " + siteId);
    }

    const accessToken = await getAccessToken(connectedGoogleAccount);
    const dataSourceName = await ensureDataSource(
        connectedGoogleAccount,
        String(selectedMerchantId),
        accessToken
    );

    const site = await db.collection("sites").findOne({ _id: ObjectId.createFromHexString(siteId) });
    if (!site) {
        throw new Error("No site found for site ID: " + siteId);
    }

    const hostname = await getCanonicalDomain(site);
    if (!hostname) {
        throw new Error("No hostname found for site ID: " + siteId);
    }

    await syncProductsToGoogle({
        merchantId: String(selectedMerchantId),
        dataSourceName,
        products: productsToSync,
        accessToken,
        hostname,
        siteId,
        connectedAccountId: String(connectedGoogleAccount._id),
        merchantName: connectedGoogleAccount?.selectedMerchantName || String(selectedMerchantId),
    });

    console.log("Done!");
}

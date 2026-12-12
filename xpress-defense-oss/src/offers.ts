import { ObjectId } from "mongodb";
import { getDb } from "./db";

export type ProductOfferMetaEntry = {
    isFeatured: boolean;
    sortIndex: number;
};

export type ProductOfferMeta = Record<string, ProductOfferMetaEntry>;

function toDate(value: unknown): Date | null {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
    if (typeof value === "string" && value.trim()) {
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
}

function toIso(value: unknown): string | null {
    const date = toDate(value);
    return date ? date.toISOString() : null;
}

function readOfferMeta(raw: unknown): Record<string, { isFeatured: boolean; sortIndex: number | null }> {
    if (!raw || typeof raw !== "object") return {};
    const meta: Record<string, { isFeatured: boolean; sortIndex: number | null }> = {};
    for (const [offerId, entry] of Object.entries(raw as Record<string, unknown>)) {
        if (!entry || typeof entry !== "object") continue;
        const record = entry as Record<string, unknown>;
        const sortIndex = record.sortIndex;
        meta[offerId] = {
            isFeatured: record.isFeatured === true,
            sortIndex: typeof sortIndex === "number" && Number.isFinite(sortIndex) ? sortIndex : null,
        };
    }
    return meta;
}

function isUpcomingOffer(offer: Record<string, unknown>, now: Date): boolean {
    const start = toDate(offer.startsAt);
    return Boolean(start && start.getTime() > now.getTime());
}

/** Enabled and not ended; not-yet-started offers only pass when `includeUpcoming` is set. */
function isListableCombo(offer: Record<string, unknown>, now: Date, includeUpcoming: boolean): boolean {
    if (offer.enabled === false) return false;
    if (!includeUpcoming && isUpcomingOffer(offer, now)) return false;
    const end = toDate(offer.endsAt);
    if (end && end.getTime() <= now.getTime()) return false;
    return true;
}

export type ListComboOffersOptions = {
    /** Also return enabled offers whose start time is still ahead. Default false (active only). */
    includeUpcoming?: boolean;
};

export async function listActiveComboOffersForProduct(
    siteId: string,
    productId: string,
    options: ListComboOffersOptions = {},
) {
    const includeUpcoming = options.includeUpcoming === true;
    if (!ObjectId.isValid(siteId) || !ObjectId.isValid(productId)) {
        const error = new Error("Invalid product id") as Error & { status: number };
        error.status = 400;
        throw error;
    }

    const db = await getDb();
    const product = await db.collection("products").findOne(
        { siteId, _id: new ObjectId(productId) },
        { projection: { offerMeta: 1 } },
    );
    const meta = readOfferMeta(product?.offerMeta);
    const now = new Date();
    const docs = await db
        .collection("store-offers")
        .find({
            siteId,
            type: "combo",
            "products.productId": productId,
        })
        .toArray();

    const offers = docs
        .filter((doc) => isListableCombo(doc as Record<string, unknown>, now, includeUpcoming))
        .map((doc) => {
            const id = String(doc._id);
            const entry = meta[id];
            return {
                ...doc,
                _id: id,
                startsAt: toIso(doc.startsAt),
                endsAt: toIso(doc.endsAt),
                createdAt: toIso(doc.createdAt),
                updatedAt: toIso(doc.updatedAt),
                isFeatured: entry?.isFeatured === true,
                sortIndex: entry?.sortIndex ?? null,
                isUpcoming: isUpcomingOffer(doc as Record<string, unknown>, now),
            };
        });

    offers.sort((a, b) => {
        const aIndex = typeof a.sortIndex === "number" ? a.sortIndex : Number.POSITIVE_INFINITY;
        const bIndex = typeof b.sortIndex === "number" ? b.sortIndex : Number.POSITIVE_INFINITY;
        if (aIndex !== bIndex) return aIndex - bIndex;
        const aCreated = toDate(a.createdAt)?.getTime() ?? 0;
        const bCreated = toDate(b.createdAt)?.getTime() ?? 0;
        return bCreated - aCreated;
    });

    return offers;
}

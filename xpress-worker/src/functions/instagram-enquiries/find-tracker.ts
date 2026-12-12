import { getDb } from "../../core/db";

export async function findTracker(siteId: string, instagramUserId: string, postId: string) {
    const db = getDb();
    const tracker = await db.collection('instagram-post-trackers').findOne({ siteId, instagramUserId, postId });
    return tracker || null;
}
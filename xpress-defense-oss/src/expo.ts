import { Expo, ExpoPushMessage } from "expo-server-sdk";
import { getDb } from "./db";
import { ObjectId } from "mongodb";
import { getRedisClient } from "./redis";

let expo: Expo;

export async function getExpo() {
    if (!expo) {
        expo = new Expo();
    }
    return expo;
}

type DeviceToken = {
    _id?: any,
    token: string,
    createdAt?: Date,
    platform: string,
    updatedAt?: Date,
    userId: string,
}

async function getDeviceTokens(siteId: string): Promise<DeviceToken[]> {
    const db = await getDb();
    const site = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) });

    if (!site) {
        throw new Error(`Site not found for siteId: ${siteId}`);
    }

    const siteusersEmail = (site.access || [])
        .map((user: any) => user.email)
        .filter((email: string) => email && typeof email === 'string' && email.trim() !== '');

    const siteUsers =
        siteusersEmail.length > 0
            ? await db.collection('users').find({ email: { $in: siteusersEmail } }).toArray()
            : [];

    const tokens: any[] =
        siteUsers.length > 0
            ? await db.collection('device_tokens').find({
                userId: { $in: siteUsers.map((c) => String(c._id)) },
            }).toArray()
            : [];

    return tokens;
}

const RATE_LIMITS = {
    'general': {
        WINDOW_IN_MINUTES: 30,
        MAX_SEND_PER_WINDOW: 3,
    },
    'new-order': {
        WINDOW_IN_MINUTES: 5,
        MAX_SEND_PER_WINDOW: 2,
    }
}

export type NotificationPurpose = keyof typeof RATE_LIMITS;

async function canSend(siteId: string, purpose: NotificationPurpose) {
    const redis = await getRedisClient();
    const key = `pn-sent:rate:${siteId}:${purpose}`;
    const count = Number(await redis.incr(key));

    const rateLimit = RATE_LIMITS[purpose] || RATE_LIMITS.general;

    if (count === 1) {
        await redis.expire(key, rateLimit.WINDOW_IN_MINUTES * 60); // 15 minutes window
    }

    if (count > rateLimit.MAX_SEND_PER_WINDOW) {
        return false;
    }

    return true;
}

export async function sendPushNotification(siteId: string, purpose: NotificationPurpose, message: Partial<ExpoPushMessage>) {
    if (!await canSend(siteId, purpose || 'general')) {
        return true;
    }

    const deviceTokens = await getDeviceTokens(siteId);
    if (deviceTokens.length === 0) {
        throw new Error(`No device tokens found for siteId: ${siteId}`);
    }
    
    message.to = deviceTokens.map((token) => token.token);
    
    const expo = await getExpo();
    const chunks = expo.chunkPushNotifications([message] as any[]);

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        try {
            const chunk = chunks[chunkIndex];
            await expo.sendPushNotificationsAsync(chunk);
        } catch (err) {
            console.error(
                `[NOTIFICATION] Failed to send notification chunk ${chunkIndex + 1}/${chunks.length}:`,
                err
            );
        }
    }

    return true;
}
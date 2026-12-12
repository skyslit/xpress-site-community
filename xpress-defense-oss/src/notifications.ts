import { sendEmail, SendEmailOptions } from "./communication";
import { getDb } from "./db";
import { NotificationPurpose, sendPushNotification } from "./expo";

const NOTIFICATION_COLLECTION = 'notifications';

type Channel = 'push' | 'email';

export type Notification = {
    _id?: any,
    siteId: string,
    title: string,
    message: string,
    cardType?: string,
    action: string,
    notificationKey?: string,
    expiryAt?: Date,
    payload?: any,
    lastUpdatedAt?: Date,
    purpose?: NotificationPurpose,
    sound?: 'default' | 'shopify_sale_sound.mp3',
    priority?: 'default' | 'normal' | 'high',
    interruptionLevel?: "active" | "critical" | "passive" | "time-sensitive",
    badge?: number,
    ttlInSeconds?: number,
    unixExpiration?: number,
    launchPage?: 'order' | 'review' | 'notification',
    skipIfAlreadySent?: boolean
    channels?: Channel[]
    emailPayload?: Omit<SendEmailOptions, 'to'> & { to?: string[] }
}

export async function sendNotification(noti: Notification) {
    const { skipIfAlreadySent = false, channels = ['push'] } = noti;
    if (!noti.siteId) {
        throw new Error('Site ID is required');
    }

    const db = await getDb();
    if (!noti.expiryAt) {
        noti.expiryAt = null;
    }

    if (!noti.cardType) {
        noti.cardType = 'default';
    }

    noti.lastUpdatedAt = new Date();

    if (noti?.notificationKey) {
        if (skipIfAlreadySent === true) {
            const existing = await db.collection(NOTIFICATION_COLLECTION).findOne({
                siteId: noti.siteId,
                notificationKey: noti.notificationKey,
            });
            if (existing) {
                return existing;
            }
        }

        noti = await db.collection(NOTIFICATION_COLLECTION).findOneAndUpdate({
            siteId: noti.siteId,
            notificationKey: noti.notificationKey
        }, {
            $set: noti
        }, { upsert: true, returnDocument: 'after' }) as any;
    } else {
        await db.collection(NOTIFICATION_COLLECTION).insertOne(noti);
    }

    if (!noti.payload) {
        noti.payload = {};
    }

    if (!noti.launchPage) {
        noti.launchPage = 'notification';
    }

    if (noti.launchPage) {
        noti.payload.type = noti.launchPage;
    }

    noti.payload.siteId = noti.siteId;
    
    if (channels.includes('push')) {
        try {
            let channelId = 'silent-notification-channel';

            if (noti.sound === 'default') {
                channelId = 'general-notification-channel';
            } else if (noti.sound === 'shopify_sale_sound.mp3') {
                channelId = 'custom-sound-channel';
            }

            try {
                await sendPushNotification(noti.siteId, noti.purpose, {
                    title: noti.title,
                    body: noti.message,
                    data: noti.payload,
                    sound: noti.sound,
                    channelId,
                    priority: noti.priority || 'default',
                    interruptionLevel: noti.interruptionLevel || 'passive',
                    badge: noti.badge,
                    collapseId: noti.notificationKey,
                    tag: noti.notificationKey,
                    ttl: noti.ttlInSeconds,
                    expiration: noti.unixExpiration,
                });
            } catch (e) {
                console.error(e);
            }
        } catch (e) {
            console.error(e);
        }
    }

    if (channels.includes('email') && noti?.emailPayload) {
        try {
            const ownerEmailIds: string[] = [];
            await sendEmail({...noti?.emailPayload, ...{ to: [...(noti?.emailPayload?.to ?? []), ...ownerEmailIds] }});
        } catch (e) {
            console.error(e);
        }
    }

    return noti;
}
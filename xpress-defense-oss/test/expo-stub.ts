import { Expo } from 'expo-server-sdk';

export const expoCalls: unknown[][] = [];

export function installExpoStub() {
    const proto = Expo.prototype as any;
    proto.chunkPushNotifications = (messages: unknown[]) => [messages];
    proto.sendPushNotificationsAsync = async (chunk: unknown[]) => {
        expoCalls.push(chunk);
        return [];
    };
}

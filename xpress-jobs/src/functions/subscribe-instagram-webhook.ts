require('dotenv').config();

import { getDb } from "../utils/db";
import { runJob } from "../utils/cron-log";

async function main() {
    console.log('Starting the instagram webhook subscription');

    const db = getDb();

    console.log('DB Name: ', db.databaseName);

    await new Promise(resolve => setTimeout(resolve, 5000));

    const connectedInstagramAccounts = await db.collection('connected-accounts').find({ isActive: true }).sort({ lastWebhookSubscribedOn: 1 }).toArray();

    console.log(`Total connected Instagram accounts: ${connectedInstagramAccounts.length}`);

    let subscribed = 0;
    let invalid = 0;
    let failed = 0;
    for (const account of connectedInstagramAccounts) {
        try {
            console.log('Subscribing webhook for account', account.instagramUserId);
            await new Promise(resolve => setTimeout(resolve, 1000));
            const accessToken = account?.data?.longLivedToken?.access_token;
            const userId = account?.instagramUserId;

            if (userId && accessToken) {
                const res = await fetch(`https://graph.instagram.com/v23.0/${userId}/subscribed_apps?subscribed_fields=messages,comments,mentions&access_token=${accessToken}`, {
                    method: 'POST'
                });

                const data = await res.json();

                if (res.ok) {
                    await db.collection('connected-accounts').updateOne({ _id: account._id }, { $set: { lastWebhookSubscribedOn: new Date() } });
                    subscribed++;
                } else {
                    failed++;
                    console.error(`Failed to subscribe webhook for account ${account._id}: ${res.statusText}`);
                    console.log('data', data);
                }
            } else {
                invalid++;
                console.error(`Invalid account data for account ${account._id}`);
            }
        } catch (error) {
            failed++;
            console.error(`Error subscribing webhook for account ${account._id}: ${error}`);
        }
    }

    const result = `accounts ${connectedInstagramAccounts.length}, subscribed ${subscribed}, invalid ${invalid}, failed ${failed}`;
    console.log(result);
    console.log('Closing DB connection');
    await db.client.close();
    return { result, failed: failed + invalid };
}

runJob('subscribe-instagram-webhook', main);
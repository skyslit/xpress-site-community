require('dotenv').config();

import { getDb } from "../utils/db";
import { runJob } from "../utils/cron-log";
import { xpressQueue } from '@skyslit/xpress-defense';

const BATCH_SIZE = 10;

async function main() {
    console.log('Starting the Google Merchant Center catalogue sync job');

    const db = getDb();
    const connectedGoogleAccounts: any = await db.collection('connected-google-accounts').find(
        { isActive: true, syncStatus: 'active' },
        { projection: { _id: 1, siteId: 1 } }
    ).toArray();

    const batches = connectedGoogleAccounts.reduce((acc, curr, index) => {
        const batchIndex = Math.floor(index / BATCH_SIZE);
        if (!acc[batchIndex]) {
            acc[batchIndex] = [];
        }
        acc[batchIndex].push(curr);
        return acc;
    }, [] as Array<Array<{ _id: unknown; siteId: string }>>);

    console.log(`Google Merchant accounts to sync: ${connectedGoogleAccounts.length}`);
    console.log(`Total batches: ${batches.length}`);

    let pushed = 0;
    let failed = 0;
    for (const batch of batches) {
        if (batch.length === 0) continue;
        try {
            const job = await xpressQueue.createJob(null, 'sync-google-merchant-catalogue', JSON.stringify({
                items: batch
            }), 1);

            await xpressQueue.pushToQueue('sync-google-merchant-catalogue', job);
            pushed++;
        } catch (error) {
            failed++;
            console.error(error);
        }
    }

    const result = `accounts ${connectedGoogleAccounts.length}, batches pushed ${pushed}, failed ${failed}`;
    console.log(result);

    console.log('Closing DB connection');
    await db.client.close();
    await xpressQueue.closeRabbitMQConnection();
    return { result, failed };
}

runJob('sync-google-merchant-catalogue', main);

require('dotenv').config();

import { getDb } from "../utils/db";
import { runJob } from "../utils/cron-log";
import { xpressQueue } from '@skyslit/xpress-defense';

const BATCH_SIZE = 10;

async function main() {
    console.log('Starting the data cleanup function');

    const db = getDb();
    let connectedMetaAccounts = await db.collection('connected-meta-accounts').find({ isActive: true, syncStatus: 'active' }, { projection: { _id: 1, siteId: 1 } }).toArray();

    const batches = connectedMetaAccounts.reduce((acc, curr, index) => {
        const batchIndex = Math.floor(index / BATCH_SIZE);
        if (!acc[batchIndex]) {
            acc[batchIndex] = [];
        }
        acc[batchIndex].push(curr);
        return acc;
    }, []);

    console.log(`Total batches: ${batches.length}`);

    let pushed = 0;
    let failed = 0;
    for (const batch of batches) {
        if (batch.length === 0) continue;
        try {
            const job = await xpressQueue.createJob(null, 'sync-meta-commerce-catalogue', JSON.stringify({
                items: batch
            }), 1);

            await xpressQueue.pushToQueue('sync-meta-commerce-catalogue', job);
            pushed++;
        } catch (error) {
            failed++;
            console.error(error);
        }
    }

    const result = `accounts ${connectedMetaAccounts.length}, batches pushed ${pushed}, failed ${failed}`;
    console.log(result);

    console.log('Closing DB connection');
    await db.client.close();
    await xpressQueue.closeRabbitMQConnection();
    return { result, failed };
}

runJob('sync-meta-commerce-catalogue', main);
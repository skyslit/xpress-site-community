require('dotenv').config();

import { ObjectId } from "mongodb";
import { getDb } from "../utils/db";
import { runJob } from "../utils/cron-log";
import moment from 'moment';
import { Db } from "mongodb";

async function deleteUserEvents(db: Db) {
    const UserEventsCollection = db.collection('user_events');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months').valueOf();
    const filter = { timestampInUtc: { $lt: threeAndHalfMonthsAgo } } // all items older than 3.5 months
    console.log(`Starting to delete user events older than 3.5 months`)
    const result = await UserEventsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} user events`);
    return result.deletedCount;
}

async function deleteUserSessions(db: Db) {
    const UserSessionsCollection = db.collection('user_sessions');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { createdAtUtc: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete user sessions older than 3.5 months`)
    const result = await UserSessionsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} user sessions`);
    return result.deletedCount;
}

async function deleteAttachedOrigins(db: Db) {
    const AttachedOriginsCollection = db.collection('analytics_attached_origins');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { createdAtUtc: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete attached origins older than 3.5 months`)
    const result = await AttachedOriginsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} attached origins`);
    return result.deletedCount;
}

async function deleteAttachedIdentities(db: Db) {
    const AttachedIdentitiesCollection = db.collection('analytics_attached_identities');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { createdAtUtc: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete attached identities older than 3.5 months`)
    const result = await AttachedIdentitiesCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} attached identities`);
    return result.deletedCount;
}

async function deleteInternalAnalytics(db: Db) {
    const InternalAnalyticsCollection = db.collection('internal-analytics');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { createdAtUtc: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete internal analytics older than 3.5 months`)
    const result = await InternalAnalyticsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} internal analytics`);
    return result.deletedCount;
}


async function deleteOldCarts(db: Db) {
    const CartsCollection = db.collection('carts');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { updatedAt: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete old carts older than 3.5 months`)
    const result = await CartsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} old carts`);
    return result.deletedCount;
}

async function deleteInstagramEnquiries(db: Db) {
    const InstagramEnquiriesCollection = db.collection('instagram-enquiries-v2');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { date: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete instagram enquiries older than 3.5 months`)
    const result = await InstagramEnquiriesCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} instagram enquiries`);
    return result.deletedCount;
}

async function deleteJobs(db: Db) {
    const JobsCollection = db.collection('jobs');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { createdAt: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete jobs older than 3.5 months`)
    const result = await JobsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} jobs`);
    return result.deletedCount;
}

async function deleteNotifications(db: Db) {
    const NotificationsCollection = db.collection('notifications');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { lastUpdatedAt: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete notifications older than 3.5 months`)
    const result = await NotificationsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} notifications`);
    return result.deletedCount;
}

async function deleteMetaCatalogSyncLogs(db: Db) {
    const MetaCatalogSyncLogsCollection = db.collection('meta-commerce-manager-sync-logs');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { createdAt: { $lt: threeAndHalfMonthsAgo.toDate() } } // all items older than 3.5 months
    console.log(`Starting to delete notifications older than 3.5 months`)
    const result = await MetaCatalogSyncLogsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} meta catalog sync logs`);
    return result.deletedCount;
}

async function deleteGoogleMerchantSyncLogs(db: Db) {
    const GoogleMerchantSyncLogsCollection = db.collection('google-merchant-center-sync-logs');
    const threeAndHalfMonthsAgo = moment().subtract(3.5, 'months');
    const filter = { createdAt: { $lt: threeAndHalfMonthsAgo.toDate() } };
    console.log(`Starting to delete Google Merchant sync logs older than 3.5 months`);
    const result = await GoogleMerchantSyncLogsCollection.deleteMany(filter);
    console.log(`Deleted ${result.deletedCount} Google Merchant sync logs`);
    return result.deletedCount;
}

async function main() {
    console.log('Starting the data cleanup function');

    const db = getDb();

    console.log('DB Name: ', db.databaseName);

    await new Promise(resolve => setTimeout(resolve, 5000));

    console.log('Starting clean up');
    const steps: Array<[string, () => Promise<number>]> = [
        ['user events', () => deleteUserEvents(db)],
        ['user sessions', () => deleteUserSessions(db)],
        ['attached origins', () => deleteAttachedOrigins(db)],
        ['attached identities', () => deleteAttachedIdentities(db)],
        ['internal analytics', () => deleteInternalAnalytics(db)],
        ['carts', () => deleteOldCarts(db)],
        ['instagram enquiries', () => deleteInstagramEnquiries(db)],
        ['jobs', () => deleteJobs(db)],
        ['notifications', () => deleteNotifications(db)],
        ['meta catalog sync logs', () => deleteMetaCatalogSyncLogs(db)],
        ['google merchant sync logs', () => deleteGoogleMerchantSyncLogs(db)],
    ];
    const counts: string[] = [];
    const failedNames: string[] = [];
    for (const [name, run] of steps) {
        try {
            const deleted = await run();
            counts.push(`${name} deleted ${deleted}`);
        } catch (error) {
            console.error(error);
            failedNames.push(name);
        }
    }

    let result = counts.join(', ');
    if (failedNames.length > 0) {
        const suffix = `failed collections: ${failedNames.join(', ')}`;
        result = result ? `${result}. ${suffix}` : suffix;
    }
    console.log(result);

    console.log('Closing DB connection');
    await db.client.close();
    return { result, failed: failedNames.length };
}

runJob('data-cleanup', main);
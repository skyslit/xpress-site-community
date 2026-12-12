require('dotenv').config();

import { ObjectId } from "mongodb";
import { getDb } from "../utils/db";
import { runJob } from "../utils/cron-log";
import moment from 'moment';

const GRAPH_API_VERSION = 'v25.0';

async function refreshInstagram(accountId: string, longLivedToken: string) {
    const response = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${longLivedToken}`);

    const data = await response.json();
    const accessToken = data.access_token;
    const db = getDb();

    if (!accessToken) {
        const message = data?.error?.message || 'No access token found';
        console.error('Error refreshing Instagram token for account: ', accountId, message);
        await db.collection('connected-accounts').updateOne({
            _id: ObjectId.createFromHexString(accountId),
        }, {
            $set: { refreshTokenErr: message, isActive: false }
        });
        throw new Error(message);
    }

    const expiresInDays = Math.floor(data.expires_in / 86400);
    const refreshAt = moment().add(expiresInDays, 'days').toDate();

    await db.collection('connected-accounts').updateOne({
        _id: ObjectId.createFromHexString(accountId),
    }, {
        $set: {
            'data.longLivedToken': data,
            refreshAt,
        },
        $unset: { refreshTokenErr: '' },
    });
}

async function refreshMeta(accountId: string, longLivedToken: string) {
    const clientId = process.env.FACEBOOK_APP_ID || '';
    const clientSecret = process.env.FACEBOOK_APP_SECRET || '';

    if (!clientId || !clientSecret) {
        throw new Error('FACEBOOK_APP_ID and FACEBOOK_APP_SECRET are required');
    }

    const url = new URL(`https://graph.facebook.com/${GRAPH_API_VERSION}/oauth/access_token`);
    url.searchParams.append('grant_type', 'fb_exchange_token');
    url.searchParams.append('client_id', clientId);
    url.searchParams.append('client_secret', clientSecret);
    url.searchParams.append('fb_exchange_token', longLivedToken);

    const response = await fetch(url.toString());
    const data = await response.json();
    const db = getDb();

    if (data?.error?.message) {
        console.error('Error refreshing Meta token for account: ', accountId, data.error.message);
        await db.collection('connected-meta-accounts').updateOne({
            _id: ObjectId.createFromHexString(accountId),
        }, {
            $set: { refreshTokenErr: data.error.message, isActive: false }
        });
        throw new Error(data.error.message);
    }

    const accessToken = data.access_token;
    if (!accessToken) {
        const message = 'No access token found';
        console.error('Error refreshing Meta token for account: ', accountId, message);
        await db.collection('connected-meta-accounts').updateOne({
            _id: ObjectId.createFromHexString(accountId),
        }, {
            $set: { refreshTokenErr: message, isActive: false }
        });
        throw new Error(message);
    }

    const expiresInDays = data.expires_in
        ? Math.floor(data.expires_in / 86400)
        : 50;
    const refreshAt = moment().add(expiresInDays, 'days').toDate();

    await db.collection('connected-meta-accounts').updateOne({
        _id: ObjectId.createFromHexString(accountId),
    }, {
        $set: {
            'data.longLivedToken': data,
            refreshAt,
        },
        $unset: { refreshTokenErr: '' },
    });
}

async function main() {
    console.log('Starting the refresh tokens function');

    const db = getDb();

    console.log('Getting Instagram accounts to refresh');

    const instagramAccounts = await db.collection('connected-accounts').find({
        refreshAt: {
            $lt: new Date()
        },
        isActive: true
    }).toArray();

    console.log('Instagram accounts to refresh: ', instagramAccounts.length);

    let instagramRefreshed = 0;
    let instagramFailed = 0;
    for (const account of instagramAccounts) {
        try {
            await refreshInstagram(account._id.toString(), account.data.longLivedToken.access_token);
            instagramRefreshed++;
            console.log('Instagram token refreshed for account: ', account._id.toString());
        } catch (e) {
            instagramFailed++;
            console.error('Error refreshing Instagram token for account: ', account._id.toString(), e);
        }
    }

    console.log('Getting Meta accounts to refresh');

    const metaAccounts = await db.collection('connected-meta-accounts').find({
        refreshAt: {
            $lt: new Date()
        },
        isActive: true
    }).toArray();

    console.log('Meta accounts to refresh: ', metaAccounts.length);

    let metaRefreshed = 0;
    let metaFailed = 0;
    for (const account of metaAccounts) {
        try {
            await refreshMeta(account._id.toString(), account.data.longLivedToken.access_token);
            metaRefreshed++;
            console.log('Meta token refreshed for account: ', account._id.toString());
        } catch (e) {
            metaFailed++;
            console.error('Error refreshing Meta token for account: ', account._id.toString(), e);
        }
    }

    const result = `instagram refreshed ${instagramRefreshed} of ${instagramAccounts.length}, failed ${instagramFailed}; meta refreshed ${metaRefreshed} of ${metaAccounts.length}, failed ${metaFailed}`;
    console.log(result);
    await db.client.close();
    return { result, failed: instagramFailed + metaFailed };
}

runJob('refresh-instagram-tokens', main);

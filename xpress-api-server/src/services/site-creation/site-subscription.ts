import { ObjectId } from 'mongodb';
import moment from 'moment-timezone';
import { xpressSecurity } from '@skyslit/xpress-defense';
import { getDb } from '../../db';
import { getPaymentsBaseUrl } from '../../lib/get-payments-base-url';
import { isSiteTrialModeEnabled } from '../app-config';

const INDIA_TIMEZONE = 'Asia/Kolkata';

/** Every new site gets its own full trial period. */
export async function ensureTrialCustomer(siteId: string, userId: string, createdAt: Date) {
    const customersCollection = getDb().collection('customers');
    const existing = await customersCollection.findOne({ siteId });
    if (existing) {
        return existing;
    }

    const unixNow = Math.floor(Date.now() / 1000);
    const unixEndOfTrial = Math.floor(
        moment.tz(createdAt, INDIA_TIMEZONE).startOf('day').add(xpressSecurity.subscriptions.TRIAL_DAYS, 'days').endOf('day').valueOf() / 1000
    );

    const trialCustomer = {
        siteId,
        userId,
        subscription: {
            isTrial: true,
            current_start: unixNow,
            created_at: unixNow,
            current_end: unixEndOfTrial,
        },
    };

    await customersCollection.insertOne(trialCustomer);
    return trialCustomer;
}

const MAX_OWNED_SITES = 3;

type CanCreateSiteResult =
    | { canCreateSite: true }
    | { canCreateSite: false; reason: 'owned_limit' | 'not_allowed' };

/** Non-deleted sites where this user has the owner role. */
async function countOwnedSites(userId: string): Promise<number> {
    const accesses = await xpressSecurity.acl.getSiteAccesses(userId);
    const ownedSiteIds = accesses
        .filter((access) => (access.roles ?? []).includes('owner'))
        .map((access) => access.siteId)
        .filter((siteId) => ObjectId.isValid(siteId));

    if (ownedSiteIds.length === 0) {
        return 0;
    }

    return getDb().collection('sites').countDocuments({
        _id: { $in: ownedSiteIds.map((siteId) => new ObjectId(siteId)) },
        isDeleted: { $ne: true },
    });
}

/** Whether this user may create a store (owned-site cap / trial / canCreateSite / PARTNER / test). */
export async function resolveCanCreateSite(
    userId: string,
    email: string,
): Promise<CanCreateSiteResult> {
    const userDoc = await getDb().collection('users').findOne({ _id: new ObjectId(userId) });
    if (!userDoc) {
        return { canCreateSite: false, reason: 'not_allowed' };
    }

    if ((await countOwnedSites(userId)) >= MAX_OWNED_SITES) {
        return { canCreateSite: false, reason: 'owned_limit' };
    }

    if (email.includes('@p.test')) {
        return { canCreateSite: true };
    }

    if (userDoc.canCreateSite === true) {
        return { canCreateSite: true };
    }

    if ((userDoc.roles || []).includes('PARTNER')) {
        return { canCreateSite: true };
    }

    if (isSiteTrialModeEnabled()) {
        return { canCreateSite: true };
    }

    return { canCreateSite: false, reason: 'not_allowed' };
}

/** Best-effort reconciliation after checkout; mirrors xpress-payments smart-sync. */
export async function syncSubscription(siteId: string): Promise<boolean> {
    try {
        const paymentsBaseUrl = getPaymentsBaseUrl();
        const response = await fetch(`${paymentsBaseUrl}/subscription/smart-sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ siteId }),
        });

        if (!response.ok) {
            const errorBody = await response.text().catch(() => '');
            console.error('Smart sync failed:', response.status, errorBody);
            return false;
        }

        return true;
    } catch (error) {
        console.error('Error syncing subscription:', error);
        return false;
    }
}

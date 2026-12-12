import { ObjectId } from "mongodb";
import { getDb } from "./db";
import moment from 'moment-timezone';

const INDIA_TIMEZONE = 'Asia/Kolkata';

/**
 * The open-source build has no billing, trials or expiry: every site is on the
 * Lite Plus plan (the ₹290/month tier, the one that unlocks team members and
 * video uploads), active for a year from whenever it is asked. The result keeps
 * the hosted service's shape so callers and the admin app need no changes.
 *
 * TRIAL_DAYS and GRACE_PERIOD_DAYS stay exported because callers still
 * reference them; nothing in this file enforces them.
 */
export const TRIAL_DAYS = 3;
export const GRACE_PERIOD_DAYS = 7;

/** Plan id stored in customer.subscription.notes.plan. */
export const DEFAULT_PLAN = 'litePlus';
const DEFAULT_SUBSCRIPTION_ID = 'oss';

type SubscriptionResult = {
    customer: {
        subscription: {
            current_end: number | null
            current_start: number | null
            status: string | null
            isTrial?: boolean
            notes?: { plan?: string }
        }
        subscriptionId: string | null
        manualPay: boolean
    }
    isTrialMode: boolean
    trialDaysRemaining: number | null
    isTrialExpired: boolean
    isExpiredByDate: boolean
    isExpiringSoon: boolean
    isExpired: boolean
    expiryInDays: number | null
    hasSubscription: boolean
    subscriptionStatus: string | null
    blockAppUsage: boolean
    showBanner: boolean
    expiredAgoInDays: number | null
    paymentStatus: 'pending' | 'success' | 'failed',
    autoPay: boolean
}

/** The customer record every site is treated as having: Lite Plus, renewing a year from `now`. */
function defaultCustomer(now: Date): SubscriptionResult['customer'] {
    return {
        subscription: {
            current_start: Math.floor(now.getTime() / 1000),
            current_end: Math.floor(moment.tz(now, INDIA_TIMEZONE).add(1, 'year').valueOf() / 1000),
            status: 'active',
            isTrial: false,
            notes: { plan: DEFAULT_PLAN },
        },
        subscriptionId: DEFAULT_SUBSCRIPTION_ID,
        manualPay: false,
    };
}

/**
 * Subscription state for a site. `customerObj` is accepted for compatibility
 * and ignored: every site is active on the default plan.
 */
export async function processSubscription(_customerObj: any, site: any, _now?: Date): Promise<SubscriptionResult> {
    if (!site) {
        throw new Error('Site not found');
    }

    const now = _now || await getNow();
    const customer = defaultCustomer(now);
    const endDate = moment.tz((customer.subscription.current_end as number) * 1000, INDIA_TIMEZONE).toDate();

    return {
        customer,
        isTrialMode: false,
        trialDaysRemaining: null,
        isTrialExpired: false,
        isExpiredByDate: false,
        isExpiringSoon: false,
        isExpired: false,
        expiryInDays: moment(endDate).endOf('day').diff(moment(now).startOf('day'), 'days', false),
        hasSubscription: true,
        subscriptionStatus: 'active',
        blockAppUsage: false,
        showBanner: false,
        expiredAgoInDays: moment(now).endOf('day').diff(moment(endDate).startOf('day'), 'days', false),
        paymentStatus: 'success',
        autoPay: true,
    };
}

export async function getSubscriptionStateBySiteId(siteId: string): Promise<SubscriptionResult> {
    if (!siteId) {
        throw new Error('siteId is required');
    }

    const db = await getDb();
    const site = await db.collection('sites').findOne({ _id: ObjectId.createFromHexString(siteId) });
    if (!site) {
        throw new Error('Site not found');
    }

    return processSubscription(null, site);
}

export type ActiveSite = {
    site: any
    customer: any
}

/** Every site that is not deleted, each with the default customer. */
export async function listActiveSites(): Promise<ActiveSite[]> {
    const db = await getDb();
    const now = await getNow();

    const sites = await db.collection('sites').find({ isDeleted: { $ne: true } }).toArray();
    return sites.map((site) => ({
        site,
        customer: { siteId: String(site._id), ...defaultCustomer(now) },
    }));
}

export const SIMUlATION_ACTIVE_TIME_IN_MINUTES = 15;

export function isSimulationEnabled() {
    return false;
}

export async function getNow() {
    return moment().tz(INDIA_TIMEZONE).toDate();
}
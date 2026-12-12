import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import moment from 'moment-timezone';
import { getDb } from '../src/db';
import {
    getNow,
    getSubscriptionStateBySiteId,
    GRACE_PERIOD_DAYS,
    isSimulationEnabled,
    listActiveSites,
    processSubscription,
    DEFAULT_PLAN,
    TRIAL_DAYS,
} from '../src/subscriptions';
import { useStateReset } from './reset';

const ZONE = 'Asia/Kolkata';

describe('subscriptions', function () {
    useStateReset();

    it('reports every site as active on the default plan for a year', async function () {
        const now = moment.tz('2026-06-15T10:00:00', ZONE).toDate();
        await assert.rejects(() => processSubscription(null, null, now), /Site not found/);

        const state = await processSubscription(null, { createdAt: now }, now);
        assert.deepEqual(state.customer, {
            subscription: {
                current_start: Math.floor(now.getTime() / 1000),
                current_end: Math.floor(moment.tz(now, ZONE).add(1, 'year').valueOf() / 1000),
                status: 'active',
                isTrial: false,
                notes: { plan: DEFAULT_PLAN },
            },
            subscriptionId: 'oss',
            manualPay: false,
        });
        assert.equal(DEFAULT_PLAN, 'litePlus');
        assert.equal(state.isTrialMode, false);
        assert.equal(state.trialDaysRemaining, null);
        assert.equal(state.isTrialExpired, false);
        assert.equal(state.isExpiredByDate, false);
        assert.equal(state.isExpiringSoon, false);
        assert.equal(state.isExpired, false);
        assert.equal(state.expiryInDays, 365);
        assert.ok((state.expiredAgoInDays as number) < 0);
        assert.equal(state.hasSubscription, true);
        assert.equal(state.subscriptionStatus, 'active');
        assert.equal(state.blockAppUsage, false);
        assert.equal(state.showBanner, false);
        assert.equal(state.paymentStatus, 'success');
        assert.equal(state.autoPay, true);
    });

    it('moves the expiry with the clock on every call', async function () {
        const site = { createdAt: moment.tz('2020-01-01', ZONE).toDate() };
        const first = moment.tz('2026-06-15T10:00:00', ZONE).toDate();
        const later = moment.tz('2027-03-01T10:00:00', ZONE).toDate();

        const a = await processSubscription(null, site, first);
        const b = await processSubscription(null, site, later);
        assert.equal(b.customer.subscription.current_end, Math.floor(moment.tz(later, ZONE).add(1, 'year').valueOf() / 1000));
        assert.ok((b.customer.subscription.current_end as number) > (a.customer.subscription.current_end as number));

        // Without an explicit clock it uses the real one.
        const live = await processSubscription(null, site);
        const expected = Math.floor(moment().add(1, 'year').valueOf() / 1000);
        assert.ok(Math.abs((live.customer.subscription.current_end as number) - expected) < 5);
    });

    it('ignores stored trial, expiry, payment and deactivation state', async function () {
        const now = moment.tz('2026-06-15T12:00:00', ZONE).toDate();
        const oldSite = { createdAt: moment.tz(now, ZONE).subtract(400, 'days').toDate() };
        const inputs: Array<[string, any, any]> = [
            ['no customer, trial long over', null, oldSite],
            ['expired trial', { subscription: { isTrial: true, current_end: unixDaysFrom(now, -30) } }, oldSite],
            ['paid, past grace', { subscriptionId: 's', subscription: { status: 'active', current_end: unixDaysFrom(now, -30), isTrial: false } }, oldSite],
            ['halted', { subscriptionId: 's', subscription: { status: 'halted', current_start: unixDaysFrom(now, -40), current_end: unixDaysFrom(now, 30), isTrial: false } }, oldSite],
            ['manual pay', { subscriptionId: 's', manualPay: true, subscription: { status: 'active', current_end: unixDaysFrom(now, 2), isTrial: false, notes: { plan: 'lite' } } }, oldSite],
            ['site deactivated', null, { ...oldSite, isSubscriptionActive: false }],
        ];

        const baseline = await processSubscription(null, oldSite, now);
        for (const [label, customerObj, site] of inputs) {
            assert.deepEqual(await processSubscription(customerObj, site, now), baseline, label);
        }
    });

    it('loads state for an existing site only', async function () {
        await assert.rejects(() => getSubscriptionStateBySiteId(''), /siteId is required/);
        await assert.rejects(() => getSubscriptionStateBySiteId(new ObjectId().toHexString()), /Site not found/);

        const siteId = new ObjectId();
        const db = await getDb();
        await db.collection('sites').insertOne({ _id: siteId, createdAt: new Date(), isSubscriptionActive: false });
        await db.collection('customers').insertOne({
            siteId: siteId.toHexString(),
            subscriptionId: 'expired',
            subscription: { status: 'halted', created_at: 2, current_end: unixDaysFrom(new Date(), -100), isTrial: false },
        });

        const state = await getSubscriptionStateBySiteId(siteId.toHexString());
        assert.equal(state.customer.subscriptionId, 'oss');
        assert.equal(state.customer.subscription.notes?.plan, 'litePlus');
        assert.equal(state.isExpired, false);
        assert.equal(state.blockAppUsage, false);
        assert.equal(GRACE_PERIOD_DAYS, 7);
        assert.equal(TRIAL_DAYS, 3);
    });

    it('lists every non-deleted site as active', async function () {
        const db = await getDb();
        const a = new ObjectId();
        const b = new ObjectId();
        const deleted = new ObjectId();
        await db.collection('sites').insertMany([
            { _id: a },
            { _id: b, isSubscriptionActive: false },
            { _id: deleted, isDeleted: true },
        ]);

        const active = await listActiveSites();
        assert.deepEqual(active.map((entry) => String(entry.site._id)).sort(), [a, b].map(String).sort());
        for (const entry of active) {
            assert.equal(entry.customer.siteId, String(entry.site._id));
            assert.equal(entry.customer.subscription.status, 'active');
            assert.equal(entry.customer.subscription.notes.plan, 'litePlus');
        }
    });

    it('ignores simulated clocks', async function () {
        assert.equal(isSimulationEnabled(), false);
        process.env.TIME_SIMULATION_ENABLED = 'true';
        assert.equal(isSimulationEnabled(), false);

        const db = await getDb();
        await db.collection('simulated_clocks').insertOne({
            time: moment.tz('2020-01-02T03:04:05', ZONE).toDate(),
            createdAt: new Date(),
        });

        const now = await getNow();
        assert.ok(Math.abs(now.getTime() - Date.now()) < 5000);
        delete process.env.TIME_SIMULATION_ENABLED;
    });
});

function unixDaysFrom(now: Date, days: number) {
    return Math.floor(moment.tz(now, ZONE).add(days, 'days').valueOf() / 1000);
}


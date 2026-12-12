import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { getDb } from '../src/db';
import { listActiveComboOffersForProduct } from '../src/offers';
import { useStateReset } from './reset';

describe('combo offers', function () {
    useStateReset();

    it('rejects ids that are not object ids', async function () {
        await assert.rejects(
            () => listActiveComboOffersForProduct('bad', 'also-bad'),
            (error: any) => error.status === 400 && error.message === 'Invalid product id',
        );
    });

    it('returns listable combos with meta, iso dates, and sort order', async function () {
        const siteId = new ObjectId().toHexString();
        const productId = new ObjectId().toHexString();
        const featuredId = new ObjectId();
        const secondId = new ObjectId();
        const plainNewId = new ObjectId();
        const plainOldId = new ObjectId();
        const disabledId = new ObjectId();
        const endedId = new ObjectId();
        const upcomingId = new ObjectId();
        const db = await getDb();

        await db.collection('products').insertOne({
            _id: new ObjectId(productId),
            siteId,
            offerMeta: {
                [featuredId.toHexString()]: { isFeatured: true, sortIndex: 1 },
                [secondId.toHexString()]: { isFeatured: false, sortIndex: 2 },
                [plainNewId.toHexString()]: { isFeatured: false, sortIndex: 'nope' },
            },
        });

        const activeStart = hoursFromNow(-2);
        const upcomingStart = hoursFromNow(3);
        const upcomingEnd = hoursFromNow(10);
        await db.collection('store-offers').insertMany([
            offer(featuredId, siteId, productId, { startsAt: activeStart, createdAt: hoursFromNow(-5) }),
            offer(secondId, siteId, productId, { startsAt: activeStart, createdAt: hoursFromNow(-4) }),
            offer(plainNewId, siteId, productId, { startsAt: activeStart, createdAt: hoursFromNow(-1) }),
            offer(plainOldId, siteId, productId, { startsAt: activeStart, createdAt: hoursFromNow(-3) }),
            offer(disabledId, siteId, productId, { enabled: false, startsAt: activeStart }),
            offer(endedId, siteId, productId, { startsAt: hoursFromNow(-5), endsAt: hoursFromNow(-1) }),
            offer(upcomingId, siteId, productId, { startsAt: upcomingStart, endsAt: upcomingEnd }),
        ]);

        const offers = await listActiveComboOffersForProduct(siteId, productId);
        assert.deepEqual(offers.map((entry) => entry._id), [
            featuredId.toHexString(),
            secondId.toHexString(),
            plainNewId.toHexString(),
            plainOldId.toHexString(),
        ]);

        const featured = offers[0];
        assert.equal(featured?.isFeatured, true);
        assert.equal(featured?.sortIndex, 1);
        assert.equal(featured?.isUpcoming, false);
        assert.equal(featured?.startsAt, activeStart.toISOString());
        assert.equal(offers[2]?.sortIndex, null);

        const withUpcoming = await listActiveComboOffersForProduct(siteId, productId, { includeUpcoming: true });
        const upcoming = withUpcoming.find((entry) => entry._id === upcomingId.toHexString());
        assert.equal(upcoming?.isUpcoming, true);
        assert.equal(upcoming?.startsAt, upcomingStart.toISOString());
        assert.equal(upcoming?.endsAt, upcomingEnd.toISOString());
    });

    it('returns offers when the product has no meta', async function () {
        const siteId = new ObjectId().toHexString();
        const productId = new ObjectId().toHexString();
        const offerId = new ObjectId();
        await (await getDb()).collection('store-offers').insertOne(
            offer(offerId, siteId, productId, { startsAt: hoursFromNow(-1) }),
        );

        const offers = await listActiveComboOffersForProduct(siteId, productId);
        assert.equal(offers.length, 1);
        assert.equal(offers[0]?.isFeatured, false);
        assert.equal(offers[0]?.sortIndex, null);
    });
});

function hoursFromNow(hours: number) {
    return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function offer(id: ObjectId, siteId: string, productId: string, extra: Record<string, unknown>) {
    return {
        _id: id,
        siteId,
        type: 'combo',
        products: [{ productId }],
        createdAt: extra.createdAt || new Date(),
        ...extra,
    };
}

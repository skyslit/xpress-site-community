import assert from 'node:assert/strict';
import { calculateTaxFromInclusivePrice, convertToInr, getGstRate } from '../src/domain-pricing';

describe('domain pricing', function () {
    it('converts nothing while the forex multiplier is zero', function () {
        assert.equal(convertToInr(1), 0);
        assert.equal(convertToInr(0), 0);
    });

    it('returns the GST rate', function () {
        assert.equal(getGstRate(), 0);
    });

    it('extracts tax from an inclusive price', function () {
        assert.equal(calculateTaxFromInclusivePrice(118), 0);
        assert.ok(Math.abs(calculateTaxFromInclusivePrice(110, 10) - 10) < 1e-9);
    });
});

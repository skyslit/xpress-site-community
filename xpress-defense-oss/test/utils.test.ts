import assert from 'node:assert/strict';
import { normalizeEmail } from '../src/utils';

describe('normalizeEmail', function () {
    it('trims and lowercases an address', function () {
        const normalized = normalizeEmail('  Person@Example.COM ');

        assert.equal(normalized.originalEmail, '  Person@Example.COM ');
        assert.equal(normalized.email, 'person@example.com');
    });
});

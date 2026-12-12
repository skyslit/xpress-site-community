import assert from 'node:assert/strict';
import { describe, it } from 'mocha';
import { getExpectedDelivery } from '../get-expected-delivery';

const NOW = new Date('2026-09-02T16:37:00+05:30');
const AFTER_LAST_SLOT = new Date('2026-09-02T19:00:00+05:30');

const STANDARD_OPTION = {
    id: 'standard',
    title: 'Standard Delivery',
    description: 'Standard shipping for your order',
    offerFreeDelivery: true,
    minOrderValue: 500,
    enabled: true,
    expectedDeliveryDays: 8,
    hideExpectedDeliveryEta: false,
    dispatchSettings: {
        dispatchDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'friday'],
        dispatchTime: [new Date(1788327019000), new Date(1788348638000)],
        timerBeforeInHours: '5',
    },
    conditionalRates: [
        { isBaseFare: true, withinDistrict: 80, withinState: 100, outOfState: 125 },
        {
            withinDistrict: 100,
            withinState: 122,
            outOfState: 150,
            lowerRangeGrams: 0,
            upperRangeGrams: 500,
            isBaseFare: false,
        },
        {
            withinDistrict: 100,
            withinState: 126,
            outOfState: 150,
            lowerRangeGrams: 500,
            isBaseFare: false,
            isLastItem: true,
        },
    ],
    isDefault: true,
};

function assertNoDispatchFallback(result: ReturnType<typeof getExpectedDelivery>) {
    assert.equal(result.nextDispatchTime, null);
    assert.equal(result.shouldTimerRun, false);
    assert.equal(result.expectedDeliveryDate?.getTime(), new Date('2026-09-10T16:37:00+05:30').getTime());
    assert.equal(result.expectedDeliveryMessage, 'Get it by Thursday, 10th September.');
}

describe('getExpectedDelivery', () => {
    describe('no dispatch', () => {
        it('uses today plus expected days when dispatchSettings is missing', () => {
            const { dispatchSettings, ...optionWithoutDispatch } = STANDARD_OPTION;
            assertNoDispatchFallback(getExpectedDelivery(NOW, optionWithoutDispatch));
        });

        it('uses today plus expected days when dispatchSettings is empty', () => {
            assertNoDispatchFallback(getExpectedDelivery(NOW, { ...STANDARD_OPTION, dispatchSettings: {} }));
        });

        it('uses today plus expected days when days are present but times are empty', () => {
            assertNoDispatchFallback(
                getExpectedDelivery(NOW, {
                    ...STANDARD_OPTION,
                    dispatchSettings: { ...STANDARD_OPTION.dispatchSettings, dispatchTime: [] },
                }),
            );
        });

        it('uses today plus expected days when times are present but days are empty', () => {
            assertNoDispatchFallback(
                getExpectedDelivery(NOW, {
                    ...STANDARD_OPTION,
                    dispatchSettings: { ...STANDARD_OPTION.dispatchSettings, dispatchDays: [] },
                }),
            );
        });

        it('says today when there is no dispatch slot and expected days is 0', () => {
            const { dispatchSettings, ...optionWithoutDispatch } = STANDARD_OPTION;
            const result = getExpectedDelivery(NOW, { ...optionWithoutDispatch, expectedDeliveryDays: 0 });
            assert.equal(result.nextDispatchTime, null);
            assert.equal(result.shouldTimerRun, false);
            assert.equal(result.expectedDeliveryDate?.getTime(), NOW.getTime());
            assert.equal(result.expectedDeliveryMessage, 'Get it today');
        });
    });

    describe('next slot', () => {
        // It is Wednesday 4:37 PM. Dispatch times are 11:00 AM and 5:00 PM, so 11:00 is past and the next slot is today at 5:00 PM.
        it('picks later today when a remaining time exists', () => {
            const result = getExpectedDelivery(NOW, STANDARD_OPTION);
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-09-02T17:00:00+05:30').getTime());
        });

        // It is Wednesday 7:00 PM, so both of today's times are gone. Thursday is not a dispatch day, so the next slot is Friday 11:00 AM.
        it('picks the next selected day first time when all of today is past', () => {
            const result = getExpectedDelivery(AFTER_LAST_SLOT, STANDARD_OPTION);
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-09-04T11:00:00+05:30').getTime());
        });

        // Times were saved as 5:00 PM then 11:00 AM. After Wednesday 7:00 PM the earlier Friday 11:00 AM slot is still chosen, not Friday 5:00 PM.
        it('sorts times so insertion order cannot skip an earlier slot', () => {
            const result = getExpectedDelivery(AFTER_LAST_SLOT, {
                ...STANDARD_OPTION,
                dispatchSettings: {
                    ...STANDARD_OPTION.dispatchSettings,
                    dispatchTime: [...STANDARD_OPTION.dispatchSettings.dispatchTime].reverse(),
                },
            });
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-09-04T11:00:00+05:30').getTime());
        });

        // Only Wednesday is selected and it is already 7:00 PM, so the next slot is next Wednesday at 11:00 AM.
        it('wraps to the same weekday next week when only today is selected and slots are past', () => {
            const result = getExpectedDelivery(AFTER_LAST_SLOT, {
                ...STANDARD_OPTION,
                dispatchSettings: { ...STANDARD_OPTION.dispatchSettings, dispatchDays: ['wednesday'] },
            });
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-09-09T11:00:00+05:30').getTime());
        });

        // Only Saturday and Sunday dispatch. It is Wednesday 4:37 PM, so the next slot is Saturday 11:00 AM.
        it('picks the next weekend day from a Wednesday', () => {
            const result = getExpectedDelivery(NOW, {
                ...STANDARD_OPTION,
                dispatchSettings: {
                    ...STANDARD_OPTION.dispatchSettings,
                    dispatchDays: ['saturday', 'sunday'],
                },
            });
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-09-05T11:00:00+05:30').getTime());
        });

        // Now is exactly the Wednesday 5:00 PM slot, so that slot is skipped. Next is Friday 11:00 AM.
        it('skips a slot that is exactly now', () => {
            const atSlot = new Date('2026-09-02T17:00:00+05:30');
            const result = getExpectedDelivery(atSlot, STANDARD_OPTION);
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-09-04T11:00:00+05:30').getTime());
        });

        // Dispatch day is stored as 'Wednesday' with a capital W. It still matches today, so the next slot is 5:00 PM.
        it('accepts mixed-case day names', () => {
            const result = getExpectedDelivery(NOW, {
                ...STANDARD_OPTION,
                dispatchSettings: { ...STANDARD_OPTION.dispatchSettings, dispatchDays: ['Wednesday'] },
            });
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-09-02T17:00:00+05:30').getTime());
        });

        // It is Wednesday 30 September 7:00 PM. Thursday is not a dispatch day, so the next slot is Friday 2 October 11:00 AM.
        it('rolls the calendar into the next month', () => {
            const endOfSeptember = new Date('2026-09-30T19:00:00+05:30');
            const result = getExpectedDelivery(endOfSeptember, STANDARD_OPTION);
            assert.equal(result.nextDispatchTime?.getTime(), new Date('2026-10-02T11:00:00+05:30').getTime());
        });
    });

    describe('message and delivery date', () => {
        it('says today when expected days is 0 and the slot is later today', () => {
            const result = getExpectedDelivery(NOW, { ...STANDARD_OPTION, expectedDeliveryDays: 0 });
            assert.equal(result.expectedDeliveryMessage, 'Get it today, 2nd September.');
            assert.equal(result.expectedDeliveryDate?.getTime(), new Date('2026-09-02T17:00:00+05:30').getTime());
        });

        it('says tomorrow when expected days is 1 and the slot is later today', () => {
            const result = getExpectedDelivery(NOW, { ...STANDARD_OPTION, expectedDeliveryDays: 1 });
            assert.equal(result.expectedDeliveryMessage, 'Get it tomorrow, 3rd September.');
            assert.equal(result.expectedDeliveryDate?.getTime(), new Date('2026-09-03T17:00:00+05:30').getTime());
        });

        it('says the calendar date when expected days is 2', () => {
            const result = getExpectedDelivery(NOW, { ...STANDARD_OPTION, expectedDeliveryDays: 2 });
            assert.equal(result.expectedDeliveryMessage, 'Get it by Friday, 4th September.');
            assert.equal(result.expectedDeliveryDate?.getTime(), new Date('2026-09-04T17:00:00+05:30').getTime());
        });

        // Next slot is Wednesday 5:00 PM plus 8 expected days → Thursday 10 September 5:00 PM
        it('uses expectedDeliveryDays from the dummy option for date and message', () => {
            const result = getExpectedDelivery(NOW, STANDARD_OPTION);
            assert.equal(result.expectedDeliveryMessage, 'Get it by Thursday, 10th September.');
            assert.equal(result.expectedDeliveryDate?.getTime(), new Date('2026-09-10T17:00:00+05:30').getTime());
        });
    });

    describe('timer', () => {
        // Wednesday 4:37 PM to today's 5:00 PM slot is under 5 hours, so the timer runs
        it('runs when the next slot is within timerBeforeInHours', () => {
            const result = getExpectedDelivery(NOW, STANDARD_OPTION);
            assert.equal(result.shouldTimerRun, true);
        });

        // Wednesday 7:00 PM to Friday 11:00 AM is more than 5 hours, so the timer does not run
        it('does not run when the next slot is more than timerBeforeInHours away', () => {
            const result = getExpectedDelivery(AFTER_LAST_SLOT, STANDARD_OPTION);
            assert.equal(result.shouldTimerRun, false);
        });

        // Wednesday 12:00 PM to today's 5:00 PM slot is exactly 5 hours. The check is strictly less than, so the timer does not run
        it('does not run when hours until the slot equals timerBeforeInHours', () => {
            const fiveHoursBeforeSlot = new Date('2026-09-02T12:00:00+05:30');
            const result = getExpectedDelivery(fiveHoursBeforeSlot, STANDARD_OPTION);
            assert.equal(result.shouldTimerRun, false);
        });

        it('does not run when timerBeforeInHours is missing', () => {
            const result = getExpectedDelivery(NOW, {
                ...STANDARD_OPTION,
                dispatchSettings: { ...STANDARD_OPTION.dispatchSettings, timerBeforeInHours: undefined },
            });
            assert.equal(result.shouldTimerRun, false);
        });

        it('does not run when timerBeforeInHours is empty', () => {
            const result = getExpectedDelivery(NOW, {
                ...STANDARD_OPTION,
                dispatchSettings: { ...STANDARD_OPTION.dispatchSettings, timerBeforeInHours: '' },
            });
            assert.equal(result.shouldTimerRun, false);
        });

        it('does not run when timerBeforeInHours is 0', () => {
            const result = getExpectedDelivery(NOW, {
                ...STANDARD_OPTION,
                dispatchSettings: { ...STANDARD_OPTION.dispatchSettings, timerBeforeInHours: '0' },
            });
            assert.equal(result.shouldTimerRun, false);
        });
    });
});

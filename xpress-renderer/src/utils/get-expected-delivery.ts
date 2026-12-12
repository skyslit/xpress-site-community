const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export type DeliveryOptionInput = {
    expectedDeliveryDays?: number;
    dispatchSettings?: {
        dispatchDays?: string[];
        dispatchTime?: Array<Date | string>;
        timerBeforeInHours?: string;
    };
};

export type ExpectedDeliveryResult = {
    expectedDeliveryMessage: string | null;
    expectedDeliveryDate: Date | null;
    nextDispatchTime: Date | null;
    shouldTimerRun: boolean;
};

function toIst(date: Date): Date {
    return new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
}

function fromIst(year: number, month: number, day: number, hour: number, minute: number): Date {
    const cal = new Date(Date.UTC(year, month, day));
    const mm = String(cal.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(cal.getUTCDate()).padStart(2, '0');
    const hh = String(hour).padStart(2, '0');
    const min = String(minute).padStart(2, '0');
    return new Date(`${cal.getUTCFullYear()}-${mm}-${dd}T${hh}:${min}:00+05:30`);
}

function getNextDispatchTime(now: Date, nowIst: Date, days: string[], times: Array<Date | string>): Date | null {
    if (!days.length || !times.length) return null;

    const selected = new Set(days.map((d) => String(d).toLowerCase()));
    const clocks = times
        .map((t) => {
            const d = toIst(new Date(t));
            return { hour: d.getHours(), minute: d.getMinutes() };
        })
        .sort((a, b) => a.hour - b.hour || a.minute - b.minute);
    const year = nowIst.getFullYear();
    const month = nowIst.getMonth();
    const date = nowIst.getDate();
    const weekday = nowIst.getDay();

    for (let offset = 0; offset < 8; offset++) {
        if (!selected.has(DAY_NAMES[(weekday + offset) % 7])) continue;
        for (const { hour, minute } of clocks) {
            const slot = fromIst(year, month, date + offset, hour, minute);
            if (slot > now) return slot;
        }
    }

    return null;
}

function addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function ordinal(day: number): string {
    const mod100 = day % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
    switch (day % 10) {
        case 1: return `${day}st`;
        case 2: return `${day}nd`;
        case 3: return `${day}rd`;
        default: return `${day}th`;
    }
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function formatMessage(nowIst: Date, deliveryDate: Date): string {
    const deliveryIst = toIst(deliveryDate);
    const diffDays =
        (Date.UTC(deliveryIst.getFullYear(), deliveryIst.getMonth(), deliveryIst.getDate()) -
            Date.UTC(nowIst.getFullYear(), nowIst.getMonth(), nowIst.getDate())) /
        86400000;
    if (diffDays === 0) {
        return `Get it today, ${ordinal(deliveryIst.getDate())} ${MONTHS[deliveryIst.getMonth()]}.`;
    }
    if (diffDays === 1) {
        return `Get it tomorrow, ${ordinal(deliveryIst.getDate())} ${MONTHS[deliveryIst.getMonth()]}.`;
    }
    return `Get it by ${WEEKDAYS[deliveryIst.getDay()]}, ${ordinal(deliveryIst.getDate())} ${MONTHS[deliveryIst.getMonth()]}.`;
}

export function getExpectedDelivery(now: Date, option: DeliveryOptionInput): ExpectedDeliveryResult {
    const expectedDays = Number(option?.expectedDeliveryDays) || 0;
    const days = option?.dispatchSettings?.dispatchDays ?? [];
    const times = option?.dispatchSettings?.dispatchTime ?? [];
    const nowIst = toIst(now);
    const nextDispatchTime = getNextDispatchTime(now, nowIst, days, times);
    const expectedDeliveryDate = nextDispatchTime
        ? addDays(nextDispatchTime, expectedDays)
        : addDays(now, expectedDays);

    const hoursLimit = Number(option?.dispatchSettings?.timerBeforeInHours);
    const shouldTimerRun =
        !!nextDispatchTime && hoursLimit > 0 && (nextDispatchTime.getTime() - now.getTime()) / 3600000 < hoursLimit;

    return {
        expectedDeliveryMessage: expectedDeliveryDate ? formatMessage(nowIst, expectedDeliveryDate) : null,
        expectedDeliveryDate,
        nextDispatchTime,
        shouldTimerRun,
    };
}

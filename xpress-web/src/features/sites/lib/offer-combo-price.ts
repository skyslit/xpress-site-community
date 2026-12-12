export type ComboPriceLine = {
    productId: string;
    price: number;
    payablePrice?: number;
    gstRate?: number;
    taxInclusive?: boolean;
    taxAmount?: number;
};

export function round2(n: number): number {
    if (!Number.isFinite(n)) return 0;
    return Number(n.toFixed(2));
}

export function toPaise(amount: number): number {
    if (!Number.isFinite(amount)) return 0;
    return Math.round(round2(amount) * 100);
}

export function linePayable(line: Pick<ComboPriceLine, "price" | "payablePrice">): number {
    return typeof line.payablePrice === "number" && Number.isFinite(line.payablePrice) ? line.payablePrice : line.price;
}

function lineExTax(line: Pick<ComboPriceLine, "price" | "gstRate" | "taxInclusive" | "taxAmount">): number {
    const rate = line.gstRate ?? 0;
    if (!(rate > 0)) return round2(line.price);
    if (line.taxInclusive) {
        const tax =
            typeof line.taxAmount === "number" && Number.isFinite(line.taxAmount)
                ? line.taxAmount
                : round2(line.price - line.price / (1 + rate / 100));
        return round2(Math.max(0, line.price - tax));
    }
    return round2(line.price);
}

export function lineBase(line: ComboPriceLine, includesTax: boolean): number {
    return includesTax ? round2(linePayable(line)) : lineExTax(line);
}

export function gstOnExTax(amount: number, rate: number | undefined): number {
    if (!rate || rate <= 0 || !Number.isFinite(amount)) return 0;
    return round2(amount * (rate / 100));
}

type SplitEntry = {
    productId: string;
    basePaise: number;
    lockedDiscount?: number;
};

type SplitResult = {
    byId: Record<string, { discountPaise: number; keptPaise: number; basePaise: number }>;
    feasible: boolean;
};

/** Share `targetPaise` across bases at one rate. Leftover paise go to the largest remainders. */
function allocateKeptPaise(basePaise: number[], targetPaise: number): number[] {
    const count = basePaise.length;
    if (count === 0) return [];
    const total = basePaise.reduce((sum, base) => sum + base, 0);
    const target = Math.min(Math.max(0, Math.trunc(targetPaise)), total);
    if (total === 0 || target === 0) return basePaise.map(() => 0);

    const kept = basePaise.map((base) => Math.floor((base * target) / total));
    const leftover = target - kept.reduce((sum, value) => sum + value, 0);
    const order = basePaise
        .map((base, index) => ({ index, remainder: (base * target) % total }))
        .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
    for (let n = 0; n < leftover && n < order.length; n++) {
        kept[order[n].index] += 1;
    }
    return kept;
}

export function splitComboDiscounts(entries: SplitEntry[], targetPaise: number): SplitResult {
    const totalBase = entries.reduce((sum, entry) => sum + entry.basePaise, 0);
    const lockedDiscountPaise = entries.map((entry) => {
        if (entry.lockedDiscount == null || !Number.isFinite(entry.lockedDiscount)) return null;
        return Math.min(entry.basePaise, Math.max(0, toPaise(entry.lockedDiscount)));
    });
    const lockedKept = entries.reduce((sum, entry, index) => {
        const locked = lockedDiscountPaise[index]
        return sum + (locked == null ? 0 : entry.basePaise - locked)
    }, 0);
    const unlockedIndexes = entries.map((_, index) => index).filter((index) => lockedDiscountPaise[index] == null);
    const unlockedBase = unlockedIndexes.reduce((sum, index) => sum + entries[index].basePaise, 0);
    const remainingTarget = targetPaise - lockedKept;
    const unlockedKept = allocateKeptPaise(
        unlockedIndexes.map((index) => entries[index].basePaise),
        Math.min(Math.max(0, remainingTarget), unlockedBase),
    );

    const byId: SplitResult["byId"] = {};
    let unlockedCursor = 0;
    for (let index = 0; index < entries.length; index++) {
        const basePaise = entries[index].basePaise;
        const locked = lockedDiscountPaise[index]
        const keptPaise =
            locked == null
                ? (unlockedKept[unlockedCursor++] ?? 0)
                : basePaise - locked
        byId[entries[index].productId] = {
            basePaise,
            keptPaise,
            discountPaise: basePaise - keptPaise,
        };
    }
    const keptSum = Object.values(byId).reduce((sum, row) => sum + row.keptPaise, 0);
    const feasible =
        targetPaise >= 0 &&
        targetPaise <= totalBase &&
        remainingTarget >= 0 &&
        remainingTarget <= unlockedBase &&
        keptSum === targetPaise;
    return { byId, feasible };
}

/** Equal split of a before-tax collective price. Null when the price cannot be split across the products. */
export function beforeTaxComboTotals(
    lines: ComboPriceLine[],
    comboPrice: number,
): { discountAmount: number; customerPays: number } | null {
    if (!Number.isFinite(comboPrice) || lines.length === 0) return null;
    const entries = lines.map((line) => ({
        productId: line.productId,
        basePaise: toPaise(lineBase(line, false)),
    }));
    const basisPaise = entries.reduce((sum, entry) => sum + entry.basePaise, 0);
    const targetPaise = toPaise(comboPrice);
    if (targetPaise < 0 || targetPaise > basisPaise) return null;
    const split = splitComboDiscounts(entries, targetPaise);
    if (!split.feasible) return null;
    const customerPaysPaise = lines.reduce((sum, line) => {
        const row = split.byId[line.productId];
        if (!row) return sum;
        return sum + row.keptPaise + toPaise(gstOnExTax(row.keptPaise / 100, line.gstRate));
    }, 0);
    return {
        discountAmount: (basisPaise - targetPaise) / 100,
        customerPays: customerPaysPaise / 100,
    };
}

export type ComboPriceLine = {
    price: number;
    payablePrice?: number;
    gstRate?: number;
    taxInclusive?: boolean;
    taxAmount?: number;
};

export function round2(amount: number): number {
    if (!Number.isFinite(amount)) return 0;
    return Number(amount.toFixed(2));
}

export function toPaise(amount: number): number {
    if (!Number.isFinite(amount)) return 0;
    return Math.round(round2(amount) * 100);
}

export function linePayable(line: Pick<ComboPriceLine, "price" | "payablePrice">): number {
    return typeof line.payablePrice === "number" && Number.isFinite(line.payablePrice) ? line.payablePrice : line.price;
}

export function lineExTax(line: ComboPriceLine): number {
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

/** Share `targetPaise` across bases at one rate. Leftover paise go to the largest remainders. */
export function allocateKeptPaise(basePaise: number[], targetPaise: number): number[] {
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

export type ComboPriceSplit = {
    includesTax: boolean;
    bases: number[];
    kept: number[];
    discountAmount: number;
    customerPays: number;
};

function asRate(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function snapshotLine(row: Record<string, unknown>): ComboPriceLine {
    const price = typeof row.price === "number" && Number.isFinite(row.price) ? row.price : 0;
    return {
        price,
        payablePrice: typeof row.payablePrice === "number" && Number.isFinite(row.payablePrice) ? row.payablePrice : undefined,
        gstRate: asRate(row.gstRate),
        taxInclusive: row.taxInclusive === true,
        taxAmount: typeof row.taxAmount === "number" && Number.isFinite(row.taxAmount) ? row.taxAmount : undefined,
    };
}

/** Equal split of a collective price. Null when the price cannot be shared across the lines. */
export function splitComboPrice(lines: ComboPriceLine[], comboPrice: number, includesTax: boolean): ComboPriceSplit | null {
    if (!Number.isFinite(comboPrice) || comboPrice < 0 || lines.length === 0) return null;
    const bases = lines.map((line) => lineBase(line, includesTax));
    const basePaise = bases.map(toPaise);
    const basisPaise = basePaise.reduce((sum, value) => sum + value, 0);
    const targetPaise = toPaise(comboPrice);
    if (targetPaise > basisPaise) return null;
    const keptPaise = allocateKeptPaise(basePaise, targetPaise);
    if (keptPaise.reduce((sum, value) => sum + value, 0) !== targetPaise) return null;
    const kept = keptPaise.map((value) => value / 100);
    const customerPaysPaise = includesTax
        ? targetPaise
        : lines.reduce(
            (sum, line, index) => sum + keptPaise[index] + toPaise(gstOnExTax(kept[index], line.gstRate)),
            0,
        );
    return {
        includesTax,
        bases,
        kept,
        discountAmount: (basisPaise - targetPaise) / 100,
        customerPays: customerPaysPaise / 100,
    };
}

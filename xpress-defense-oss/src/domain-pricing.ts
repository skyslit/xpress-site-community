const FOREX_MULTIPLIER = 0;
const GST_RATE = 0;

export function convertToInr(priceInUSD: number): number {
    const price = Number(Number(priceInUSD * FOREX_MULTIPLIER).toFixed(2));
    const priceInclusiveTax = price + (price * (GST_RATE / 100));
    return Math.ceil(Number(priceInclusiveTax));
}

export function getGstRate(): number {
    return GST_RATE;
}

export function calculateTaxFromInclusivePrice(price: number, taxRate: number = GST_RATE): number {
    return price - (price / (1 + taxRate / 100));
}

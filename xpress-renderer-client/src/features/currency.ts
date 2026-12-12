export function getCurrencySymbol(): string {
    return (window as any).__XPRESS_SITE_DATA?.currencySymbol || '₹';
}

/** Missing / IN → GST; otherwise Tax. */
export function getTaxLabel(): string {
    const code = String((window as any).__XPRESS_SITE_DATA?.site?.meta?.countryCode ?? '')
        .trim()
        .toUpperCase();
    return !code || code === 'IN' ? 'GST' : 'Tax';
}

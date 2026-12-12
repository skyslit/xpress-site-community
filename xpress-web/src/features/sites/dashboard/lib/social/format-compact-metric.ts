/** Compact display for social counts (likes, views, etc.). Null, undefined, or NaN → em dash. */
export function formatCompactMetric(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—'
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'k'
  return String(n)
}

export function formatInr(amount: number, currencySymbol: string): string {
  return `${currencySymbol}${Number(amount).toLocaleString('en-IN', {
    maximumFractionDigits: 0,
  })}`
}

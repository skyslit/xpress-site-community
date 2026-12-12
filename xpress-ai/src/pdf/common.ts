/** Tailwind's gray scale, matching the storefront's look. */
export const COLORS = {
    gray50: '#f9fafb',
    gray100: '#f3f4f6',
    gray200: '#e5e7eb',
    gray400: '#9ca3af',
    gray500: '#6b7280',
    gray600: '#4b5563',
    gray700: '#374151',
    gray800: '#1f2937',
    gray900: '#111827',
    emerald700: '#047857',
} as const;

export type PageSize = { width: number; height: number };

/** Paper sizes accepted by /api/v1/pdf, in PDF points (1/72 inch). */
export const PAGE_SIZES: Record<string, PageSize> = {
    A0: { width: 2383.94, height: 3370.39 },
    A1: { width: 1683.78, height: 2383.94 },
    A2: { width: 1190.55, height: 1683.78 },
    A3: { width: 841.89, height: 1190.55 },
    A4: { width: 595.28, height: 841.89 },
    A5: { width: 419.53, height: 595.28 },
    A6: { width: 297.64, height: 419.53 },
    A7: { width: 209.76, height: 297.64 },
    A8: { width: 147.4, height: 209.76 },
    A9: { width: 104.88, height: 147.4 },
    A10: { width: 73.7, height: 104.88 },
    Letter: { width: 612, height: 792 },
    Legal: { width: 612, height: 1008 },
    Tabloid: { width: 792, height: 1224 },
    Ledger: { width: 1224, height: 792 },
};

export function num(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
}

export function formatDate(value: unknown): string {
    if (!value) return 'N/A';
    const date = new Date(value as any);
    if (Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
}

export function formatTime(value: unknown): string {
    if (!value) return '';
    const date = new Date(value as any);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

const DEFAULT_PRIMARY = '#2BA26F';

export function getColors(primaryColorFromDb: string) {
    const normalizeHexColor = (value: unknown): string | null => {
        if (typeof value !== 'string') return null;
        const v = value.trim();
        // support #RGB, #RRGGBB, #RRGGBBAA
        if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v)) return v;
        return null;
    };

    const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
        const h = hex.replace('#', '');
        if (h.length === 3) {
            const r = parseInt(h[0] + h[0], 16);
            const g = parseInt(h[1] + h[1], 16);
            const b = parseInt(h[2] + h[2], 16);
            return { r, g, b };
        }
        if (h.length === 6 || h.length === 8) {
            const r = parseInt(h.slice(0, 2), 16);
            const g = parseInt(h.slice(2, 4), 16);
            const b = parseInt(h.slice(4, 6), 16);
            return { r, g, b };
        }
        return null;
    };

    const srgbToLinear = (c: number) => {
        const v = c / 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };

    const pickForegroundForBg = (rgb: { r: number; g: number; b: number }) => {
        // Relative luminance per WCAG
        const L =
            0.2126 * srgbToLinear(rgb.r) +
            0.7152 * srgbToLinear(rgb.g) +
            0.0722 * srgbToLinear(rgb.b);
        // Simple threshold: dark bg => white text
        return L < 0.5 ? '#ffffff' : '#111111';
    };

    const primaryHex = normalizeHexColor(primaryColorFromDb) || DEFAULT_PRIMARY;
    const primaryRgb = hexToRgb(primaryHex);
    const primaryForeground = primaryRgb ? pickForegroundForBg(primaryRgb) : '#ffffff';

    return {
        primaryColor: primaryHex,
        primaryForeground: primaryForeground,
        primaryRgb: primaryRgb ? `${primaryRgb.r} ${primaryRgb.g} ${primaryRgb.b}` : null,
        primaryRgbObj: primaryRgb
    }
}
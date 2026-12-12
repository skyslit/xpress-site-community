export type PaymentMark = {
    id: string;
    label: string;
};

const MARK_LABEL: Record<string, string> = {
    visa: 'VISA',
    mastercard: 'Mastercard',
    amex: 'AMEX',
    rupay: 'RuPay',
    upi: 'UPI',
    'google-pay': 'GPay',
    phonepe: 'PhonePe',
    paytm: 'Paytm',
    bhim: 'BHIM',
};

type PaymentMarkMethod = {
    id?: string;
    acceptedPayments?: unknown;
};

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function chip(label: string, color: string, width: number): string {
    const safe = escapeHtml(label);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="22" viewBox="0 0 ${width} 22" role="img" aria-label="${safe}"><rect x="0.5" y="0.5" width="${width - 1}" height="21" rx="4" fill="#ffffff" stroke="#E5E7EB"/><text x="${width / 2}" y="15" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="10" font-weight="700" fill="${color}">${safe}</text></svg>`;
}

const MARK_SVG: Record<string, string> = {
    visa: chip('VISA', '#1A1F71', 42),
    mastercard: `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="22" viewBox="0 0 36 22" role="img" aria-label="Mastercard"><rect x="0.5" y="0.5" width="35" height="21" rx="4" fill="#ffffff" stroke="#E5E7EB"/><circle cx="15" cy="11" r="5" fill="#EB001B"/><circle cx="21" cy="11" r="5" fill="#F79E1B"/></svg>`,
    amex: chip('AMEX', '#2E77BC', 46),
    rupay: chip('RuPay', '#097939', 48),
    upi: chip('UPI', '#F47920', 36),
    'google-pay': chip('GPay', '#5F6368', 44),
    phonepe: chip('PhonePe', '#5F259F', 62),
    paytm: chip('Paytm', '#00BAF2', 48),
    bhim: chip('BHIM', '#008C44', 44),
};

function markFromEntry(entry: unknown): PaymentMark | null {
    if (typeof entry === 'string') {
        const id = entry.trim();
        if (!id) return null;
        return { id, label: MARK_LABEL[id] || id };
    }
    if (!entry || typeof entry !== 'object') return null;
    const record = entry as { id?: unknown; label?: unknown };
    const id = typeof record.id === 'string' ? record.id.trim() : '';
    if (!id) return null;
    const label = typeof record.label === 'string' && record.label.trim()
        ? record.label.trim()
        : (MARK_LABEL[id] || id);
    return { id, label };
}

export function acceptedMarksForMethod(method: PaymentMarkMethod): PaymentMark[] {
    if (method?.id === 'upi' || method?.id === 'cod') return [];
    if (!Array.isArray(method?.acceptedPayments)) return [];
    const seen = new Set<string>();
    const marks: PaymentMark[] = [];
    for (const entry of method.acceptedPayments) {
        const mark = markFromEntry(entry);
        if (!mark || seen.has(mark.id)) continue;
        seen.add(mark.id);
        marks.push(mark);
    }
    return marks;
}

export function renderAcceptedPaymentMarks(marks: PaymentMark[]): string {
    if (!marks.length) return '';
    const html = marks.map((mark) => {
        const known = MARK_SVG[mark.id];
        if (known) return known;
        const width = Math.min(160, Math.max(44, mark.label.length * 7 + 16));
        return chip(mark.label, '#111827', width);
    });
    return `<span class="inline-flex items-center gap-1.5 flex-wrap">${html.join('')}</span>`;
}

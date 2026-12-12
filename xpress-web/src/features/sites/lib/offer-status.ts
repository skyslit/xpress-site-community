/** Human-readable duration such as "3 hours" or "2 days" for offer start/end labels. */
export function formatSpan(ms: number): string {
    const minutes = Math.max(1, Math.round(ms / 60000));
    if (minutes < 60) return minutes === 1 ? '1 minute' : `${minutes} minutes`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return hours === 1 ? '1 hour' : `${hours} hours`;
    const days = Math.round(hours / 24);
    if (days < 30) return days === 1 ? '1 day' : `${days} days`;
    const months = Math.round(days / 30);
    if (months < 12) return months === 1 ? '1 month' : `${months} months`;
    const years = Math.max(1, Math.round(months / 12));
    return years === 1 ? '1 year' : `${years} years`;
}

export type OfferStatusTone = 'active' | 'upcoming' | 'expired' | 'disabled';

export function offerStatusTone(
    offer: { enabled?: boolean; startsAt?: string | null; endsAt?: string | null },
    now = Date.now(),
): OfferStatusTone {
    if (offer.enabled === false) return 'disabled';
    const start = offer.startsAt ? new Date(offer.startsAt).getTime() : NaN;
    const end = offer.endsAt ? new Date(offer.endsAt).getTime() : NaN;
    if (Number.isFinite(start) && start > now) return 'upcoming';
    if (Number.isFinite(end) && end <= now) return 'expired';
    return 'active';
}

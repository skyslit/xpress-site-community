import { getDb } from '../db';

function pickDomain(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Canonical storefront domain for SEO (sitemap/robots).
 * Prefers a verified/issued custom domain; otherwise primary, then first entry.
 */
export async function getCanonicalDomain(site: any): Promise<string | null> {
    const domains = site?.site?.meta?.domains;
    if (!Array.isArray(domains) || domains.length === 0) return null;

    const siteId = site?._id != null ? String(site._id) : null;

    for (const entry of domains) {
        if (entry?.type !== 'custom') continue;
        const domain = pickDomain(entry?.domain);
        if (!domain) continue;
        if (entry.verified === true) return domain;
        if (
            siteId &&
            (await getDb().collection('domains').findOne({ siteId, domain, status: 'issued' }))
        ) {
            return domain;
        }
    }

    return (
        pickDomain(domains.find((d: any) => d?.type === 'primary')?.domain) ||
        pickDomain(domains[0]?.domain)
    );
}
